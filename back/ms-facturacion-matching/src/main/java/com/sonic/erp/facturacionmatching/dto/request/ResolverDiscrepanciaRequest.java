
package com.sonic.erp.facturacionmatching.dto.request;

public record ResolverDiscrepanciaRequest(
        String justificacionCierre,
        String responsable,
        String evidencia
) {
}
