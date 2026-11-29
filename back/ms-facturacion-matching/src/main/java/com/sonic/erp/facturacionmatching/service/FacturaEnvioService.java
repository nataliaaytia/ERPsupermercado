package com.sonic.erp.facturacionmatching.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sonic.erp.facturacionmatching.dto.response.EnvioFacturacionResponse;
import com.sonic.erp.facturacionmatching.dto.response.EventoFacturaValidadaPayload;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.SolicitudEnvioFacturacion;
import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.SolicitudEnvioFacturacionRepository;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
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
public class FacturaEnvioService {

    private final FacturaProveedorRepository facturaRepository;
    private final DetalleFacturaRepository detalleRepository;
    private final ValidacionMatchingRepository validacionRepository;
    private final SolicitudEnvioFacturacionRepository solicitudRepository;
    private final PubSubFacturacionPublisher pubSubPublisher;
    private final ObjectMapper objectMapper;

    @Transactional(noRollbackFor = NegocioException.class)
    public EnvioFacturacionResponse transferirFacturaAFacturacion(Long idFactura, String usuarioSolicitante) {
        //Bloquear la factura para evitar envíos concurrentes
        FacturaProveedor factura = facturaRepository.findByIdForUpdate(idFactura)
                .orElseThrow(() -> new NegocioException("Factura no encontrada con ID: " + idFactura, HttpStatus.NOT_FOUND));

        Integer versionActual = factura.getVersion() != null ? factura.getVersion() : 1;

        //Verificar si ya existe una solicitud para (idFactura, versionActual)
        Optional<SolicitudEnvioFacturacion> existenteOpt =
                solicitudRepository.findByFacturaAndVersionForUpdate(idFactura, versionActual);

        if (existenteOpt.isPresent()) {
            SolicitudEnvioFacturacion existente = existenteOpt.get();
            if ("PUBLICADO".equalsIgnoreCase(existente.getEstado())) {
                return mapearRespuesta(existente, true,
                        "La versión aprobada de esta factura ya fue publicada previamente (idempotente).");
            }
            //estaba en ERROR_PUBLICACION o PENDIENTE_PUBLICACION, reintenta con los MISMOS IDs estables
            return ejecutarPublicacion(existente, factura, true);
        }

        //Validar que la versión actual tenga aprobación vigente
        Optional<ValidacionMatching> validacionOpt =
                validacionRepository.findTopByFacturaIdFacturaAndVersionFacturaOrderByFechaValidacionDesc(
                        idFactura, versionActual);

        boolean aprobadaPorMatching = validacionOpt.isPresent()
                && ("APROBADA".equalsIgnoreCase(validacionOpt.get().getResultado())
                || "VALIDADA".equalsIgnoreCase(validacionOpt.get().getResultado()));

        boolean aprobadaPorEstadoFactura = "VALIDADA".equalsIgnoreCase(factura.getEstado())
                || "APROBADA".equalsIgnoreCase(factura.getEstado());

        if (!aprobadaPorMatching && !aprobadaPorEstadoFactura) {
            throw new NegocioException(
                    "La factura v" + versionActual + " no tiene una aprobación vigente para ser transferida. Estado actual: " + factura.getEstado(),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        //Construir contrato con eventId y correlationId estables
        String eventId = "EVT-FAC-" + idFactura + "-V" + versionActual + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        String correlationId = "CORR-ORD-" + factura.getIdOrden() + "-FAC-" + idFactura;

        List<DetalleFactura> detalles = detalleRepository.findByFacturaIdFactura(idFactura);
        ValidacionMatching val = validacionOpt.orElse(null);

        EventoFacturaValidadaPayload payload = EventoFacturaValidadaPayload.builder()
                .eventId(eventId)
                .correlationId(correlationId)
                .tipoEvento("FACTURA_COMPRA_VALIDADA")
                .origen("MS_FACTURACION_MATCHING")
                .fechaEvento(LocalDateTime.now())
                .idFactura(factura.getIdFactura())
                .versionFactura(versionActual)
                .idOrden(factura.getIdOrden())
                .numeroFactura(factura.getNumero())
                .idProveedor(factura.getIdProveedor())
                .nitProveedor(factura.getNitProveedor())
                .razonSocialProveedor(factura.getRazonSocialProveedor())
                .fechaEmision(factura.getFechaEmision())
                .fechaVencimiento(factura.getFechaVencimiento())
                .condicionPago(factura.getCondicionPago())
                .moneda(factura.getMoneda())
                .montoTotal(factura.getMontoTotal())
                .saldoPendiente(factura.getSaldoEfectivo())
                .estadoFactura(factura.getEstado())
                .idValidacion(val != null ? val.getIdValidacion() : null)
                .resultadoValidacion(val != null ? val.getResultado() : factura.getEstado())
                .fechaValidacion(val != null ? val.getFechaValidacion() : null)
                .responsableValidacion(val != null ? val.getResponsable() : null)
                .detalles(detalles.stream().map(d -> EventoFacturaValidadaPayload.DetalleItemPayload.builder()
                        .idDetalle(d.getIdDetalle())
                        .idDetalleOrden(d.getIdDetalleOrden())
                        .idProducto(d.getIdProducto())
                        .descripcion(d.getDescripcion())
                        .cantidad(d.getCantidad())
                        .precio(d.getPrecio())
                        .descuento(d.getDescuento())
                        .impuestoAdicional(d.getImpuestoAdicional())
                        .subtotal(d.getSubtotal())
                        .build()).toList())
                .build();

        String payloadJson;
        try {
            payloadJson = objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            throw new NegocioException("Error al serializar el contrato de factura: " + e.getMessage(), HttpStatus.INTERNAL_SERVER_ERROR);
        }

        //Registrar solicitud de salida transaccional antes de publicar
        SolicitudEnvioFacturacion nuevaSolicitud = SolicitudEnvioFacturacion.builder()
                .factura(factura)
                .versionFactura(versionActual)
                .eventId(eventId)
                .correlationId(correlationId)
                .topicoDestino(pubSubPublisher.getNombreTopicoCompleto())
                .payloadJson(payloadJson)
                .estado("PENDIENTE_PUBLICACION")
                .intentos(0)
                .fechaCreacion(LocalDateTime.now())
                .usuarioSolicitante(usuarioSolicitante != null && !usuarioSolicitante.isBlank() ? usuarioSolicitante : "sistema")
                .build();

        SolicitudEnvioFacturacion guardada = solicitudRepository.save(nuevaSolicitud);

        return ejecutarPublicacion(guardada, factura, false);
    }

    private EnvioFacturacionResponse ejecutarPublicacion(
            SolicitudEnvioFacturacion solicitud, FacturaProveedor factura, boolean esReintento) {
        solicitud.setIntentos(solicitud.getIntentos() + 1);

        try {
            String messageId = pubSubPublisher.publicarFacturaValidada(solicitud);
            solicitud.setEstado("PUBLICADO");
            solicitud.setMessageIdPubSub(messageId);
            solicitud.setFechaPublicacion(LocalDateTime.now());
            solicitud.setUltimoError(null);
            solicitudRepository.save(solicitud);

            factura.setEstado("ENVIADA_FACTURACION");
            factura.setFechaEnvioPagos(LocalDateTime.now());
            facturaRepository.save(factura);

            String msg = esReintento
                    ? "Reintento completado: factura publicada en Pub/Sub conservando el eventId original."
                    : "Factura validada registrada y publicada en Pub/Sub correctamente.";

            return mapearRespuesta(solicitud, esReintento, msg);
        } catch (Exception ex) {
            solicitud.setEstado("ERROR_PUBLICACION");
            solicitud.setUltimoError(ex.getMessage());
            solicitudRepository.save(solicitud);

            throw new NegocioException(
                    "La solicitud quedó registrada con eventId " + solicitud.getEventId()
                            + ", pero falló la publicación en Pub/Sub: " + ex.getMessage(),
                    HttpStatus.BAD_GATEWAY
            );
        }
    }

    @Transactional(readOnly = true)
    public List<EnvioFacturacionResponse> historialEnvios(Long idFactura) {
        return solicitudRepository.findByFacturaIdFacturaOrderByFechaCreacionDesc(idFactura)
                .stream()
                .map(s -> mapearRespuesta(s, false, "Registro de salida"))
                .toList();
    }

    private EnvioFacturacionResponse mapearRespuesta(
            SolicitudEnvioFacturacion s, boolean reintentoIdempotente, String mensaje) {
        return EnvioFacturacionResponse.builder()
                .idSolicitud(s.getIdSolicitud())
                .idFactura(s.getFactura().getIdFactura())
                .numeroFactura(s.getFactura().getNumero())
                .versionFactura(s.getVersionFactura())
                .eventId(s.getEventId())
                .correlationId(s.getCorrelationId())
                .topicoDestino(s.getTopicoDestino())
                .estadoEnvio(s.getEstado())
                .messageIdPubSub(s.getMessageIdPubSub())
                .intentos(s.getIntentos())
                .fechaCreacion(s.getFechaCreacion())
                .fechaPublicacion(s.getFechaPublicacion())
                .reintentoIdempotente(reintentoIdempotente)
                .mensaje(mensaje)
                .build();
    }
}