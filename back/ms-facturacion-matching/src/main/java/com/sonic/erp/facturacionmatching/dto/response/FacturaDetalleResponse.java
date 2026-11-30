package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record FacturaDetalleResponse(
        Long idFactura,
        String numeroFactura,
        Integer version,
        String estado,
        LocalDate fechaEmision,
        LocalDateTime fechaRegistro,
        String condicionPago,
        String moneda,
        BigDecimal total,
        BigDecimal totalDeclarado,
        Proveedor proveedor,
        Orden orden,
        List<Linea> detalles
) {
    public record Proveedor(Long idProveedor, String nit, String razonSocial) {
    }

    public record Orden(Long idOrden, String numero) {
    }

    public record Linea(
            Long idDetalleOrden,
            Long idProducto,
            String descripcion,
            Integer cantidad,
            BigDecimal precioUnitario,
            BigDecimal descuento,
            BigDecimal impuestoAdicional,
            BigDecimal subtotal
    ) {
    }
}