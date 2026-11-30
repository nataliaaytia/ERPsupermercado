package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record BusquedaFacturasResponse(
        int pagina,
        int tamano,
        long total,
        int paginas,
        List<FacturaResumen> elementos
) {
    public record FacturaResumen(
            Long idFactura,
            String numeroFactura,
            Long idOrden,
            Long idProveedor,
            String razonSocialProveedor,
            String nitProveedor,
            LocalDate fechaEmision,
            String estado,
            Integer version,
            String moneda,
            BigDecimal total
    ) {
    }
}