package com.sonic.erp.facturacionmatching.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sonic.erp.facturacionmatching.dto.request.RespuestaFacturacionEventoRequest;
import com.sonic.erp.facturacionmatching.dto.response.RespuestaFacturacionConsultaResponse;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.RespuestaFacturacion;
import com.sonic.erp.facturacionmatching.entity.SolicitudEnvioFacturacion;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.RespuestaFacturacionRepository;
import com.sonic.erp.facturacionmatching.repository.SolicitudEnvioFacturacionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class FacturaRespuestaService {

    private final RespuestaFacturacionRepository respuestaRepository;
    private final SolicitudEnvioFacturacionRepository solicitudRepository;
    private final FacturaProveedorRepository facturaRepository;
    private final ObjectMapper objectMapper;

    @Transactional
    public RespuestaFacturacionConsultaResponse procesarRespuestaFacturacion(
            RespuestaFacturacionEventoRequest evento, String rawJson) {

        String resultadoNormalizado = evento.getResultado().trim().toUpperCase();
        if (!"ACEPTADA".equals(resultadoNormalizado) && !"RECHAZADA".equals(resultadoNormalizado)) {
            throw new NegocioException(
                    "Resultado inválido: '" + evento.getResultado() + "'. Valores permitidos: ACEPTADA, RECHAZADA.",
                    HttpStatus.BAD_REQUEST
            );
        }

        String responseEventId = (evento.getResponseEventId() != null && !evento.getResponseEventId().isBlank())
                ? evento.getResponseEventId().trim()
                : "RESP-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();

        //por ID de evento de respuesta
        Optional<RespuestaFacturacion> porEvento = respuestaRepository.findByResponseEventId(responseEventId);
        if (porEvento.isPresent()) {
            return mapearRespuesta(porEvento.get(), true,
                    "Evento de respuesta duplicado detectado (idempotente). No se registró nuevamente.");
        }

        //localizar y bloquear la solicitud de envio correlacionada
        SolicitudEnvioFacturacion solicitud = buscarSolicitudCorrelacionada(evento);

        //una solicitud solo registra una respuesta definitiva una vez
        Optional<RespuestaFacturacion> yaRespondida = respuestaRepository.findBySolicitudEnvioIdSolicitud(solicitud.getIdSolicitud());
        if (yaRespondida.isPresent()) {
            return mapearRespuesta(yaRespondida.get(), true,
                    "La solicitud " + solicitud.getCorrelationId() + " ya tenía una respuesta de negocio registrada ("
                            + yaRespondida.get().getResultado() + ").");
        }

        FacturaProveedor factura = solicitud.getFactura();
        LocalDateTime ahora = LocalDateTime.now();

        String jsonGuardar = rawJson;
        if (jsonGuardar == null || jsonGuardar.isBlank()) {
            try {
                jsonGuardar = objectMapper.writeValueAsString(evento);
            } catch (Exception e) {
                jsonGuardar = "{}";
            }
        }

        //registrar la aceptacion o rechazo de negocio
        RespuestaFacturacion nuevaRespuesta = RespuestaFacturacion.builder()
                .solicitudEnvio(solicitud)
                .factura(factura)
                .versionFactura(solicitud.getVersionFactura())
                .responseEventId(responseEventId)
                .correlationId(solicitud.getCorrelationId())
                .eventIdOriginal(solicitud.getEventId())
                .resultado(resultadoNormalizado)
                .motivo(evento.getMotivo().trim())
                .codigoExternoFacturacion(evento.getCodigoExternoFacturacion())
                .fechaRespuestaExterna(evento.getFechaRespuestaExterna() != null ? evento.getFechaRespuestaExterna() : ahora)
                .fechaRecepcionErp(ahora)
                .payloadCrudoJson(jsonGuardar)
                .build();

        RespuestaFacturacion guardada = respuestaRepository.save(nuevaRespuesta);

        //actualizar estados de la solicitud y de la factura original
        if ("ACEPTADA".equals(resultadoNormalizado)) {
            solicitud.setEstado("ACEPTADA_FACTURACION");
            factura.setEstado("ACEPTADA_FACTURACION");
        } else {
            solicitud.setEstado("RECHAZADA_FACTURACION");
            factura.setEstado("RECHAZADA_FACTURACION");
        }

        solicitudRepository.save(solicitud);
        facturaRepository.save(factura);

        return mapearRespuesta(guardada, false,
                "Respuesta de Facturación (" + resultadoNormalizado + ") registrada y correlacionada con la factura.");
    }

    @Transactional(readOnly = true)
    public List<RespuestaFacturacionConsultaResponse> consultarRespuestasPorFactura(Long idFactura) {
        if (!facturaRepository.existsById(idFactura)) {
            throw new NegocioException("Factura no encontrada con ID: " + idFactura, HttpStatus.NOT_FOUND);
        }
        return respuestaRepository.findByFacturaIdFacturaOrderByFechaRecepcionErpDesc(idFactura)
                .stream()
                .map(r -> mapearRespuesta(r, false, "Respuesta correlacionada con la factura original"))
                .toList();
    }

    private SolicitudEnvioFacturacion buscarSolicitudCorrelacionada(RespuestaFacturacionEventoRequest evento) {
        if (evento.getEventIdOriginal() != null && !evento.getEventIdOriginal().isBlank()) {
            Optional<SolicitudEnvioFacturacion> porEventId =
                    solicitudRepository.findByEventIdForUpdate(evento.getEventIdOriginal().trim());
            if (porEventId.isPresent()) {
                return porEventId.get();
            }
        }

        List<SolicitudEnvioFacturacion> porCorrelation =
                solicitudRepository.findByCorrelationIdForUpdate(evento.getCorrelationId().trim());
        if (!porCorrelation.isEmpty()) {
            return porCorrelation.get(0);
        }

        throw new NegocioException(
                "No existe ninguna solicitud de envío correlacionada con correlationId: " + evento.getCorrelationId(),
                HttpStatus.NOT_FOUND
        );
    }

    private RespuestaFacturacionConsultaResponse mapearRespuesta(
            RespuestaFacturacion r, boolean idempotente, String mensaje) {
        FacturaProveedor f = r.getFactura();
        SolicitudEnvioFacturacion s = r.getSolicitudEnvio();

        return RespuestaFacturacionConsultaResponse.builder()
                .idRespuesta(r.getIdRespuesta())
                .responseEventId(r.getResponseEventId())
                .resultado(r.getResultado())
                .motivo(r.getMotivo())
                .codigoExternoFacturacion(r.getCodigoExternoFacturacion())
                .fechaRespuestaExterna(r.getFechaRespuestaExterna())
                .fechaRecepcionErp(r.getFechaRecepcionErp())
                .idSolicitud(s.getIdSolicitud())
                .eventIdOriginal(r.getEventIdOriginal())
                .correlationId(r.getCorrelationId())
                .estadoSolicitud(s.getEstado())
                .idFactura(f.getIdFactura())
                .numeroFactura(f.getNumero())
                .versionFactura(r.getVersionFactura())
                .idOrden(f.getIdOrden())
                .razonSocialProveedor(f.getRazonSocialProveedor())
                .montoTotalFactura(f.getMontoTotal())
                .saldoPendienteFactura(f.getSaldoEfectivo())
                .estadoActualFactura(f.getEstado())
                .idempotente(idempotente)
                .mensaje(mensaje)
                .build();
    }
}