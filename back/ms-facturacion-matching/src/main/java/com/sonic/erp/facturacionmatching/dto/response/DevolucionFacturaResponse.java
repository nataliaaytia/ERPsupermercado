
package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDateTime;

public record DevolucionFacturaResponse(
        Long idDevolucion,
        Long idFactura,
        Integer versionFactura,
        String motivo,
        LocalDateTime fechaDevolucion,
        String responsable
) {
}
