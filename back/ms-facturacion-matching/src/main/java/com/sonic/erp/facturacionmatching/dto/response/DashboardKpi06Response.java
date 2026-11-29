package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class DashboardKpi06Response {

    // identificacion del indicador (ficha KPI-06)
    private String codigoKpi;
    private String nombreKpi;
    private String unidadMedida;

    // Filtros y corte aplicados
    private LocalDate fechaDesde;
    private LocalDate fechaHasta;
    private LocalDate fechaCorte;
    private String rolConsultante;

    // resultado del KPI y semaforo
    private BigDecimal porcentajeConciliadas; // KPI-06 (%)
    private BigDecimal metaPorcentaje;        // 95.00%
    private boolean cumpleMeta;
    private String semaforo;                  // VERDE, AMARILLO, ROJO, SIN_DATOS
    private String interpretacion;

    //totales para grafico circular (Conformes vs Observadas)
    private int totalFacturasEvaluadas;
    private int facturasConciliadasCorrectamente;
    private int facturasConDiferencias;
    private int evaluacionesHistoricasDescartadasPorVigencia;

    //desglose por factura (1 sola evaluacion vigente por factura)
    private List<FacturaEvaluadaKpiItem> detalleFacturas;

    @Data
    @Builder
    public static class FacturaEvaluadaKpiItem {
        private Long idFactura;
        private String numeroFactura;
        private Long idOrden;
        private Long idProveedor;
        private String razonSocialProveedor;
        private LocalDate fechaEmision;
        private BigDecimal montoTotal;
        private Long idValidacionVigente;
        private Integer versionVigente;
        private LocalDateTime fechaEvaluacionVigente;
        private String estadoMatching;       // CONFORME, OBSERVADA
        private boolean conciliadaCorrectamente;
        private String detalleDiferencia;
    }
}