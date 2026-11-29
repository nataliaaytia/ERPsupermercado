package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Data
@Builder
public class VencimientoFacturaResponse {
    private Long idHistorial;
    private Long idFactura;
    private String numeroFactura;
    private LocalDate fechaEmision;
    private String condicionPago;
    private LocalDate fechaVencimiento;
    private String tipoProgramacion;
    private BigDecimal montoTotal;
    private BigDecimal saldoPendiente;
    private String estadoFactura;
    private String motivo;
    private String usuarioResponsable;
    private LocalDateTime fechaCambio;
    private String mensaje;
}