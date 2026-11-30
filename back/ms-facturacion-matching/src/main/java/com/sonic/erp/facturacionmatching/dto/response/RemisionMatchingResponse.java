package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDateTime;

public record RemisionMatchingResponse(
        Long idRemision,
        Long idFactura,
        Integer versionFactura,
        String referencia,
        Long idOrden,
        String numeroOrden,
        LocalDateTime fechaRemision,
        FacturaDetalleResponse factura
) {
}