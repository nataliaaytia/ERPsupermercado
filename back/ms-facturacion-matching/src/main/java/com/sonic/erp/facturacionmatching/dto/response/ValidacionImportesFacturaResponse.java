package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record ValidacionImportesFacturaResponse(
        String moneda,
        boolean conforme,
        BigDecimal bruto,
        BigDecimal descuentos,
        BigDecimal impuestos,
        BigDecimal subtotal,
        BigDecimal total,
        BigDecimal totalDeclarado,
        BigDecimal diferencia,
        List<String> errores,
        List<ImporteLinea> detalles
) {
    public record ImporteLinea(
            Long idDetalleOrden,
            BigDecimal bruto,
            BigDecimal descuento,
            BigDecimal impuesto,
            BigDecimal subtotal,
            BigDecimal total
    ) {
    }
}