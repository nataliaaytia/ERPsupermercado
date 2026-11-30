package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;

public record DiscrepanciaCantidadDTO(
        Long idFactura,
        Long idOrden,
        Long idDetalleOrden,
        Long idProducto,
        BigDecimal cantidadFacturada,
        BigDecimal cantidadRecibida,
        BigDecimal cantidadAceptada,
        BigDecimal cantidadRechazada,
        BigDecimal excedenteFacturado,
        boolean productoAjeno,
        boolean tieneDiferencia,
        String resultado
) {
}