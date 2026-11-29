package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record RegistrarFacturaResponse(
        Long idFactura,
        Long idOrden,
        Long idProveedor,
        String numeroFactura,
        LocalDate fechaEmision,
        LocalDateTime fechaRegistro,
        String condicionPago,
        String moneda,
        BigDecimal total,
        BigDecimal totalDeclarado,
        String estado,
        Integer version
) {
}