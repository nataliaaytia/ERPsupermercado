
package com.sonic.erp.facturacionmatching.dto.request;

import java.math.BigDecimal;

public record ToleranciaPrecioRequest(
        String tipo,
        BigDecimal valor,
        String usuario,
        Boolean permisoConfiguracion
) {
}
