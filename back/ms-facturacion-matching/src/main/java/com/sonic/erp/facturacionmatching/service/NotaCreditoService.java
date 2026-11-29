package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.RegistrarNotaCreditoRequest;
import com.sonic.erp.facturacionmatching.dto.response.NotaCreditoResponse;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.NotaCredito;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.NotaCreditoRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;

@Service
@RequiredArgsConstructor
public class NotaCreditoService {

    private final NotaCreditoRepository notaCreditoRepository;
    private final FacturaProveedorRepository facturaRepository;

    @Transactional
    public NotaCreditoResponse registrarNotaCredito(RegistrarNotaCreditoRequest request) {
        //Verificar que la factura exista
        FacturaProveedor factura = facturaRepository.findById(request.getIdFactura())
                .orElseThrow(() -> new NegocioException(
                        "Factura no encontrada con ID: " + request.getIdFactura(),
                        HttpStatus.NOT_FOUND
                ));

        //Validar que la factura sea apta para ajuste
        BigDecimal saldoDisponible = factura.getSaldoEfectivo();
        if ("ANULADA".equalsIgnoreCase(factura.getEstado())
                || "SALDADA".equalsIgnoreCase(factura.getEstado())
                || saldoDisponible.compareTo(BigDecimal.ZERO) <= 0) {
            throw new NegocioException(
                    "La factura no es apta para ajuste. Estado actual: " + factura.getEstado() + ", saldo: " + saldoDisponible,
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        //Validar que el importe no supere el saldo ajustable de la factura
        if (request.getMonto().compareTo(saldoDisponible) > 0) {
            throw new NegocioException(
                    String.format("El importe de la nota (%.2f) supera el saldo ajustable de la factura (%.2f).",
                            request.getMonto(), saldoDisponible),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        //Validar unicidad por proveedor y número
        String numeroLimpio = request.getNumero().trim();
        if (notaCreditoRepository.existsByIdProveedorAndNumeroIgnoreCase(factura.getIdProveedor(), numeroLimpio)) {
            throw new NegocioException(
                    "Ya existe una nota de crédito con el número '" + numeroLimpio + "' para el proveedor ID " + factura.getIdProveedor(),
                    HttpStatus.CONFLICT
            );
        }

        //Guardar en estado PENDIENTE (no se aplica hasta validarse)
        NotaCredito nuevaNota = NotaCredito.builder()
                .factura(factura)
                .idProveedor(factura.getIdProveedor())
                .idDevolucion(request.getIdDevolucion())
                .numero(numeroLimpio)
                .fecha(request.getFecha())
                .motivo(request.getMotivo().trim())
                .monto(request.getMonto())
                .estado("PENDIENTE")
                .build();

        NotaCredito guardada = notaCreditoRepository.save(nuevaNota);
        return mapearRespuesta(guardada, "Nota de crédito registrada correctamente. Pendiente de validación.");
    }

    @Transactional
    public NotaCreditoResponse validarNotaCredito(Long idNota) {
        NotaCredito nota = notaCreditoRepository.findByIdForUpdate(idNota)
                .orElseThrow(() -> new NegocioException("Nota de crédito no encontrada con ID: " + idNota, HttpStatus.NOT_FOUND));

        if (!"PENDIENTE".equalsIgnoreCase(nota.getEstado())) {
            throw new NegocioException(
                    "Solo se pueden validar notas en estado PENDIENTE. Estado actual: " + nota.getEstado(),
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        nota.setEstado("VALIDADA");
        NotaCredito actualizada = notaCreditoRepository.save(nota);
        return mapearRespuesta(actualizada, "Nota de crédito validada y lista para aplicación.");
    }

    @Transactional(readOnly = true)
    public List<NotaCreditoResponse> listarPorFactura(Long idFactura) {
        return notaCreditoRepository.findByFacturaIdFactura(idFactura)
                .stream()
                .map(n -> mapearRespuesta(n, "Nota de crédito registrada"))
                .toList();
    }

    private NotaCreditoResponse mapearRespuesta(NotaCredito n, String mensaje) {
        return NotaCreditoResponse.builder()
                .idNota(n.getIdNota())
                .idFactura(n.getFactura().getIdFactura())
                .numeroFactura(n.getFactura().getNumero())
                .idProveedor(n.getIdProveedor())
                .idDevolucion(n.getIdDevolucion())
                .numero(n.getNumero())
                .fecha(n.getFecha())
                .motivo(n.getMotivo())
                .monto(n.getMonto())
                .estado(n.getEstado())
                .mensaje(mensaje)
                .build();
    }
}