package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.ProgramarVencimientoRequest;
import com.sonic.erp.facturacionmatching.dto.response.VencimientoFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.HistorialVencimientoFactura;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.HistorialVencimientoFacturaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class FacturaVencimientoService {

    private final FacturaProveedorRepository facturaRepository;
    private final HistorialVencimientoFacturaRepository historialRepository;

    @Transactional
    public VencimientoFacturaResponse programarVencimiento(Long idFactura, ProgramarVencimientoRequest request) {
        //bloquear y verificar existencia de la factura
        FacturaProveedor factura = facturaRepository.findByIdForUpdate(idFactura)
                .orElseThrow(() -> new NegocioException("Factura no encontrada con ID: " + idFactura, HttpStatus.NOT_FOUND));

        if ("ANULADA".equalsIgnoreCase(factura.getEstado()) || "SALDADA".equalsIgnoreCase(factura.getEstado())) {
            throw new NegocioException(
                    "No se puede programar vencimiento para una factura en estado: " + factura.getEstado(),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        if (factura.getFechaEmision() == null) {
            throw new NegocioException(
                    "La factura no tiene una fecha de emisión registrada para calcular el vencimiento.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        String condicionNormalizada = request.getCondicionPago().trim().toUpperCase();
        LocalDate fechaCalculadaOAutorizada;
        String tipoProgramacion;

        //determinar fecha calculada vs autorizada manual
        if (request.getFechaVencimientoManual() != null) {
            validarCondicionPago(condicionNormalizada, true);
            if (request.getMotivo() == null || request.getMotivo().isBlank()) {
                throw new NegocioException(
                        "Debe indicar un motivo de autorización cuando ingresa una fecha de vencimiento manual.",
                        HttpStatus.BAD_REQUEST
                );
            }
            fechaCalculadaOAutorizada = request.getFechaVencimientoManual();
            tipoProgramacion = "AUTORIZADA_MANUAL";
        } else {
            int diasPlazo = obtenerDiasPorCondicion(condicionNormalizada);
            fechaCalculadaOAutorizada = factura.getFechaEmision().plusDays(diasPlazo);
            tipoProgramacion = "CALCULADA";
        }

        //validar el tiempo
        if (fechaCalculadaOAutorizada.isBefore(factura.getFechaEmision())) {
            throw new NegocioException(
                    "La fecha de vencimiento (" + fechaCalculadaOAutorizada
                            + ") no puede ser anterior a la fecha de emisión (" + factura.getFechaEmision() + ").",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        //si ya tenia vencimiento previo y cambia, exigir motivo de reprogramacion
        boolean esReprogramacion = factura.getFechaVencimiento() != null;
        if (esReprogramacion && (request.getMotivo() == null || request.getMotivo().isBlank())) {
            throw new NegocioException(
                    "La obligación ya tenía un vencimiento programado (" + factura.getFechaVencimiento()
                            + "). Debe registrar un motivo para modificarlo.",
                    HttpStatus.BAD_REQUEST
            );
        }

        String motivoFinal = (request.getMotivo() != null && !request.getMotivo().isBlank())
                ? request.getMotivo().trim()
                : "Programación automática según condición " + condicionNormalizada;

        //registrar trazabilidad del cambio
        HistorialVencimientoFactura historial = HistorialVencimientoFactura.builder()
                .factura(factura)
                .condicionPagoAnterior(factura.getCondicionPago())
                .condicionPagoNueva(condicionNormalizada)
                .fechaVencimientoAnterior(factura.getFechaVencimiento())
                .fechaVencimientoNueva(fechaCalculadaOAutorizada)
                .tipoProgramacion(tipoProgramacion)
                .motivo(motivoFinal)
                .usuarioResponsable(request.getUsuarioResponsable().trim())
                .fechaCambio(LocalDateTime.now())
                .build();

        HistorialVencimientoFactura guardado = historialRepository.save(historial);

        //actualizar la obligacion de compra
        factura.setCondicionPago(condicionNormalizada);
        factura.setFechaVencimiento(fechaCalculadaOAutorizada);
        facturaRepository.save(factura);

        return mapearRespuesta(guardado, factura,
                "Vencimiento programado correctamente (" + tipoProgramacion + ").");
    }

    @Transactional(readOnly = true)
    public List<VencimientoFacturaResponse> obtenerHistorialVencimientos(Long idFactura) {
        FacturaProveedor factura = facturaRepository.findById(idFactura)
                .orElseThrow(() -> new NegocioException("Factura no encontrada con ID: " + idFactura, HttpStatus.NOT_FOUND));

        return historialRepository.findByFacturaIdFacturaOrderByFechaCambioDesc(idFactura)
                .stream()
                .map(h -> mapearRespuesta(h, factura, "Registro histórico de vencimiento"))
                .toList();
    }

    private void validarCondicionPago(String condicion, boolean permitePersonalizada) {
        switch (condicion) {
            case "CONTADO", "CREDITO_15", "CREDITO_30", "CREDITO_45", "CREDITO_60" -> { }
            case "PERSONALIZADA" -> {
                if (!permitePersonalizada) {
                    throw new NegocioException(
                            "La condición PERSONALIZADA requiere enviar fechaVencimientoManual.",
                            HttpStatus.BAD_REQUEST
                    );
                }
            }
            default -> throw new NegocioException(
                    "Condición de pago no válida: '" + condicion
                            + "'. Permitidas: CONTADO, CREDITO_15, CREDITO_30, CREDITO_45, CREDITO_60, PERSONALIZADA.",
                    HttpStatus.BAD_REQUEST
            );
        }
    }

    private int obtenerDiasPorCondicion(String condicion) {
        validarCondicionPago(condicion, false);
        return switch (condicion) {
            case "CONTADO" -> 0;
            case "CREDITO_15" -> 15;
            case "CREDITO_30" -> 30;
            case "CREDITO_45" -> 45;
            case "CREDITO_60" -> 60;
            default -> 0;
        };
    }

    private VencimientoFacturaResponse mapearRespuesta(
            HistorialVencimientoFactura h, FacturaProveedor f, String mensaje) {
        return VencimientoFacturaResponse.builder()
                .idHistorial(h.getIdHistorial())
                .idFactura(f.getIdFactura())
                .numeroFactura(f.getNumero())
                .fechaEmision(f.getFechaEmision())
                .condicionPago(h.getCondicionPagoNueva())
                .fechaVencimiento(h.getFechaVencimientoNueva())
                .tipoProgramacion(h.getTipoProgramacion())
                .montoTotal(f.getMontoTotal())
                .saldoPendiente(f.getSaldoEfectivo())
                .estadoFactura(f.getEstado())
                .motivo(h.getMotivo())
                .usuarioResponsable(h.getUsuarioResponsable())
                .fechaCambio(h.getFechaCambio())
                .mensaje(mensaje)
                .build();
    }
}