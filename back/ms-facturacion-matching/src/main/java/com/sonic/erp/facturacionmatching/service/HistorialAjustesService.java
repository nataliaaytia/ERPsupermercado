package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.AplicacionNotaCreditoResponse;
import com.sonic.erp.facturacionmatching.dto.response.HistorialAjustesObligacionResponse;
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
import java.util.Comparator;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class HistorialAjustesService {

    private static final Set<String> ROLES_CON_PERMISO_SALDO = Set.of(
            "ENCARGADO_FACTURACION", "ADMIN", "AUDITOR", "TESORERIA"
    );

    private static final Set<String> ROLES_SOLO_LECTURA_DOCUMENTOS = Set.of(
            "COMPRAS", "ALMACEN"
    );

    private final FacturaProveedorRepository facturaRepository;
    private final NotaCreditoRepository notaCreditoRepository;
    private final NotaCreditoAplicacionService aplicacionService;

    @Transactional(readOnly = true)
    public HistorialAjustesObligacionResponse consultarHistorialAjustes(Long idFactura, String rolHeader) {
        String rolNormalizado = (rolHeader != null && !rolHeader.isBlank())
                ? rolHeader.trim().toUpperCase()
                : "ENCARGADO_FACTURACION";

        boolean puedeVerSaldo = ROLES_CON_PERMISO_SALDO.contains(rolNormalizado);
        boolean puedeVerDocumentos = puedeVerSaldo || ROLES_SOLO_LECTURA_DOCUMENTOS.contains(rolNormalizado);

        if (!puedeVerDocumentos) {
            throw new NegocioException(
                    "El rol '" + rolNormalizado + "' no tiene permisos para consultar el historial de ajustes de la obligación.",
                    HttpStatus.FORBIDDEN
            );
        }

        //obtener referencia de la factura
        FacturaProveedor factura = facturaRepository.findById(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "Factura no encontrada con ID: " + idFactura,
                        HttpStatus.NOT_FOUND
                ));

        //obtener todas las notas vinculadas (aplicadas, validadas y pendientes)
        List<NotaCredito> notas = notaCreditoRepository.findByFacturaIdFactura(idFactura)
                .stream()
                .sorted(Comparator.comparing(NotaCredito::getIdNota))
                .toList();

        //obtener movimientos financieros de ajuste aplicados
        List<AplicacionNotaCreditoResponse> movimientos = aplicacionService.listarMovimientosPorFactura(idFactura);

        //valcular totales de ajustes aplicados vs pendientes
        BigDecimal totalAplicadas = notas.stream()
                .filter(n -> "APLICADA".equalsIgnoreCase(n.getEstado()))
                .map(NotaCredito::getMonto)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalPendientes = notas.stream()
                .filter(n -> "PENDIENTE".equalsIgnoreCase(n.getEstado()) || "VALIDADA".equalsIgnoreCase(n.getEstado()))
                .map(NotaCredito::getMonto)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        List<HistorialAjustesObligacionResponse.NotaAjusteItemResponse> notasMapeadas = notas.stream()
                .map(n -> HistorialAjustesObligacionResponse.NotaAjusteItemResponse.builder()
                        .idNota(n.getIdNota())
                        .numeroNota(n.getNumero())
                        .idDevolucion(n.getIdDevolucion())
                        .fechaNota(n.getFecha())
                        .motivo(n.getMotivo())
                        .monto(n.getMonto())
                        .estado(n.getEstado())
                        .aplicadaEnSaldo("APLICADA".equalsIgnoreCase(n.getEstado()))
                        .build())
                .toList();

        //exponer saldo resultante solo si el rol tiene permiso financiero
        BigDecimal saldoResultanteVisible = puedeVerSaldo ? factura.getSaldoEfectivo() : null;

        return HistorialAjustesObligacionResponse.builder()
                .idFactura(factura.getIdFactura())
                .numeroFactura(factura.getNumero())
                .idOrden(factura.getIdOrden())
                .idProveedor(factura.getIdProveedor())
                .razonSocialProveedor(factura.getRazonSocialProveedor())
                .fechaEmision(factura.getFechaEmision())
                .fechaVencimiento(factura.getFechaVencimiento())
                .moneda(factura.getMoneda())
                .estadoFactura(factura.getEstado())
                .montoOriginalFactura(factura.getMontoTotal())
                .totalNotasAplicadas(totalAplicadas)
                .totalNotasPendientesPorAplicar(totalPendientes)
                .saldoResultante(saldoResultanteVisible)
                .permisoVerSaldo(puedeVerSaldo)
                .rolConsultante(rolNormalizado)
                .cantidadNotasTotal(notasMapeadas.size())
                .cantidadMovimientosAplicados(movimientos.size())
                .notasCredito(notasMapeadas)
                .movimientosFinancieros(movimientos)
                .build();
    }
}