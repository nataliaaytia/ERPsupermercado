package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

@Data
@Builder
public class SeguimientoVencimientosResponse {

    // parametros de corte aplicados
    private LocalDate fechaCorte;
    private int diasProximo;
    private String filtroEstadoVencimiento;

    // resumen ejecutivo de saldos por categoría
    private int totalObligaciones;
    private int cantidadVencidas;
    private int cantidadProximas;
    private int cantidadEnPlazo;
    private int cantidadSinProgramar;

    private BigDecimal montoTotalVencido;
    private BigDecimal montoTotalProximo;
    private BigDecimal montoTotalEnPlazo;
    private BigDecimal saldoTotalPendiente;

    // listado priorizado de obligaciones
    private List<ObligacionVencimientoItem> obligaciones;

    @Data
    @Builder
    public static class ObligacionVencimientoItem {
        private Long idFactura;
        private String numeroFactura;
        private Long idOrden;
        private Long idProveedor;
        private String nitProveedor;
        private String razonSocialProveedor;
        private LocalDate fechaEmision;
        private LocalDate fechaVencimiento;
        private String condicionPago;
        private String moneda;
        private BigDecimal montoTotal;
        private BigDecimal saldoPendiente;
        private String estadoFactura;
        private String estadoVencimiento; // VENCIDA, PROXIMA, EN_PLAZO, SIN_PROGRAMAR
        private Long diasDiferencia;      // Negativo = dias vencidos, Positivo = días restantes
        private String prioridad;         // ALTA, MEDIA, BAJA
    }
}