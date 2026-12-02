package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDateTime;

/** Estado de la factura después de registrar un resultado o una decisión. */
public record DecisionFacturaResponse(
        Long idFactura,
        Integer version,
        String estado,
        String resultado,
        Integer intento,
        LocalDateTime fecha
) {
}
