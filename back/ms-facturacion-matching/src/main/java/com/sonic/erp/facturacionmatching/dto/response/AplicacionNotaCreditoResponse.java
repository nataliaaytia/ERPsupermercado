package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
public class AplicacionNotaCreditoResponse {
    private Long idMovimiento;
    private Long idFactura;
    private String numeroFactura;
    private Long idNota;
    private String numeroNota;
    private BigDecimal saldoAnterior;
    private BigDecimal montoDescontado;
    private BigDecimal saldoNuevo;
    private String estadoFactura;
    private String estadoNota;
    private LocalDateTime fechaAplicacion;
    private boolean idempotente;
    private String mensaje;
}