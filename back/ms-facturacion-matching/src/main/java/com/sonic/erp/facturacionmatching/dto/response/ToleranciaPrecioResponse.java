
package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ToleranciaPrecioResponse(
        Long idTolerancia,
        String tipo,
        BigDecimal valor,
        Integer version,
        String usuario,
        LocalDateTime fechaRegistro,
        Boolean vigente
) {
}
