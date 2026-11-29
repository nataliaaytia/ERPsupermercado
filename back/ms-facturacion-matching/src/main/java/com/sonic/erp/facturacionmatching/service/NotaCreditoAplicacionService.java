package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.AplicarNotaCreditoRequest;
import com.sonic.erp.facturacionmatching.dto.response.AplicacionNotaCreditoResponse;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.MovimientoAjusteSaldo;
import com.sonic.erp.facturacionmatching.entity.NotaCredito;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.MovimientoAjusteSaldoRepository;
import com.sonic.erp.facturacionmatching.repository.NotaCreditoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class NotaCreditoAplicacionService {

    private final NotaCreditoRepository notaCreditoRepository;
    private final FacturaProveedorRepository facturaRepository;
    private final MovimientoAjusteSaldoRepository movimientoRepository;

    @Transactional
    public AplicacionNotaCreditoResponse aplicarNotaCredito(AplicarNotaCreditoRequest request, String idempotencyKeyHeader) {
        String claveIdempotencia = (idempotencyKeyHeader != null && !idempotencyKeyHeader.isBlank())
                ? idempotencyKeyHeader.trim()
                : "NOTA-" + request.getIdNota();

        // 1. Verificación rápida de idempotencia por clave o por idNota
        Optional<MovimientoAjusteSaldo> existentePorClave = movimientoRepository.findByClaveIdempotencia(claveIdempotencia);
        if (existentePorClave.isPresent()) {
            return mapearRespuesta(existentePorClave.get(), true, "Aplicación ya procesada previamente (idempotente por clave).");
        }

        Optional<MovimientoAjusteSaldo> existentePorNota = movimientoRepository.findByNotaCreditoIdNota(request.getIdNota());
        if (existentePorNota.isPresent()) {
            return mapearRespuesta(existentePorNota.get(), true, "La nota de crédito ya fue aplicada anteriormente (idempotente).");
        }

        // 2. Bloquear nota de crédito y obligación para evitar concurrencia
        NotaCredito nota = notaCreditoRepository.findByIdForUpdate(request.getIdNota())
                .orElseThrow(() -> new NegocioException("Nota de crédito no encontrada con ID: " + request.getIdNota(), HttpStatus.NOT_FOUND));

        FacturaProveedor factura = facturaRepository.findByIdForUpdate(nota.getFactura().getIdFactura())
                .orElseThrow(() -> new NegocioException("Obligación de compra (factura) asociada no encontrada.", HttpStatus.NOT_FOUND));

        // 3. Validar estado de la nota de crédito
        if (!"VALIDADA".equalsIgnoreCase(nota.getEstado())) {
            throw new NegocioException(
                    "La nota de crédito debe estar en estado VALIDADA para aplicarse. Estado actual: " + nota.getEstado(),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        // 4. Validar importe de la nota
        BigDecimal montoNota = nota.getMonto();
        if (montoNota == null || montoNota.compareTo(BigDecimal.ZERO) <= 0) {
            throw new NegocioException("El importe de la nota de crédito debe ser mayor a cero.", HttpStatus.BAD_REQUEST);
        }

        // 5. Validar saldo ajustable y regla: saldo nunca por debajo de cero
        BigDecimal saldoAnterior = factura.getSaldoEfectivo();
        if (saldoAnterior.compareTo(BigDecimal.ZERO) <= 0 || "ANULADA".equalsIgnoreCase(factura.getEstado())) {
            throw new NegocioException("La obligación de compra no tiene saldo ajustable disponible.", HttpStatus.UNPROCESSABLE_ENTITY);
        }

        if (montoNota.compareTo(saldoAnterior) > 0) {
            throw new NegocioException(
                    String.format("El monto de la nota (%.2f) supera el saldo pendiente de la obligación (%.2f). El saldo no puede quedar por debajo de cero.",
                            montoNota, saldoAnterior),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        // 6. Calcular nuevo saldo y actualizar estados
        BigDecimal saldoNuevo = saldoAnterior.subtract(montoNota);
        factura.setSaldoPendiente(saldoNuevo);
        if (saldoNuevo.compareTo(BigDecimal.ZERO) == 0) {
            factura.setEstado("SALDADA");
        } else {
            factura.setEstado("AJUSTADA_PARCIAL");
        }

        nota.setEstado("APLICADA");

        facturaRepository.save(factura);
        notaCreditoRepository.save(nota);

        // 7. Guardar el movimiento de ajuste
        MovimientoAjusteSaldo movimiento = MovimientoAjusteSaldo.builder()
                .factura(factura)
                .notaCredito(nota)
                .claveIdempotencia(claveIdempotencia)
                .saldoAnterior(saldoAnterior)
                .montoDescontado(montoNota)
                .saldoNuevo(saldoNuevo)
                .fechaAplicacion(LocalDateTime.now())
                .usuarioResponsable(request.getUsuarioResponsable() != null ? request.getUsuarioResponsable() : "sistema")
                .observacion(request.getObservacion())
                .build();

        MovimientoAjusteSaldo guardado = movimientoRepository.save(movimiento);

        return mapearRespuesta(guardado, false, "Nota de crédito aplicada correctamente.");
    }

    @Transactional(readOnly = true)
    public List<AplicacionNotaCreditoResponse> listarMovimientosPorFactura(Long idFactura) {
        return movimientoRepository.findByFacturaIdFacturaOrderByFechaAplicacionDesc(idFactura)
                .stream()
                .map(m -> mapearRespuesta(m, false, "Movimiento registrado"))
                .toList();
    }

    private AplicacionNotaCreditoResponse mapearRespuesta(MovimientoAjusteSaldo m, boolean idempotente, String mensaje) {
        return AplicacionNotaCreditoResponse.builder()
                .idMovimiento(m.getIdMovimiento())
                .idFactura(m.getFactura().getIdFactura())
                .numeroFactura(m.getFactura().getNumero())
                .idNota(m.getNotaCredito().getIdNota())
                .numeroNota(m.getNotaCredito().getNumero())
                .saldoAnterior(m.getSaldoAnterior())
                .montoDescontado(m.getMontoDescontado())
                .saldoNuevo(m.getSaldoNuevo())
                .estadoFactura(m.getFactura().getEstado())
                .estadoNota(m.getNotaCredito().getEstado())
                .fechaAplicacion(m.getFechaAplicacion())
                .idempotente(idempotente)
                .mensaje(mensaje)
                .build();
    }
}