
package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record MatchingTresViasResponse(
        Long idValidacion,
        Long idFactura,
        Long idOrden,
        Integer versionFactura,
        Integer intento,
        LocalDateTime fechaValidacion,
        BigDecimal totalOrden,
        BigDecimal totalFacturado,
        String resultado,
        String observacion,
        String responsable
) {
}
