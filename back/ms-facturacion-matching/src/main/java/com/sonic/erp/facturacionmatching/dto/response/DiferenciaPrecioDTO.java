package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;

public record DiferenciaPrecioDTO(
        Long idFactura,
        Long idOrden,
        Long idDetalleOrden,
        Long idProducto,
        BigDecimal precioFacturado,
        BigDecimal precioAcordado,
        BigDecimal diferenciaPrecio,
        BigDecimal descuentoFacturado,
        BigDecimal descuentoAcordado,
        BigDecimal diferenciaDescuento,
        boolean tieneDiferencia,
        String resultado
) {
}