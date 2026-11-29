package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@Builder
public class NotaCreditoResponse {
    private Long idNota;
    private Long idFactura;
    private String numeroFactura;
    private Long idProveedor;
    private Long idDevolucion;
    private String numero;
    private LocalDate fecha;
    private String motivo;
    private BigDecimal monto;
    private String estado;
    private String mensaje;
}