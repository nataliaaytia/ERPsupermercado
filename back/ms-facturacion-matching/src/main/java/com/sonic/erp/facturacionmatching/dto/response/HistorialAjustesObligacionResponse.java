package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@Builder
public class HistorialAjustesObligacionResponse {

    //referencia de la obligación
    private Long idFactura;
    private String numeroFactura;
    private Long idOrden;
    private Long idProveedor;
    private String razonSocialProveedor;
    private LocalDate fechaEmision;
    private LocalDate fechaVencimiento;
    private String moneda;
    private String estadoFactura;

    //importes y saldo resultante
    private BigDecimal montoOriginalFactura;
    private BigDecimal totalNotasAplicadas;
    private BigDecimal totalNotasPendientesPorAplicar;
    private BigDecimal saldoResultante;
    private boolean permisoVerSaldo;
    private String rolConsultante;

    // contadores de trazabilidad
    private int cantidadNotasTotal;
    private int cantidadMovimientosAplicados;

    // detalle de notas vinculadas
    private List<NotaAjusteItemResponse> notasCredito;

    // detalle cronologico de movimientos financieros aplicados
    private List<AplicacionNotaCreditoResponse> movimientosFinancieros;

    @Data
    @Builder
    public static class NotaAjusteItemResponse {
        private Long idNota;
        private String numeroNota;
        private Long idDevolucion;
        private LocalDate fechaNota;
        private String motivo;
        private BigDecimal monto;
        private String estado; // PENDIENTE, VALIDADA, APLICADA, ANULADA
        private boolean aplicadaEnSaldo;
    }
}