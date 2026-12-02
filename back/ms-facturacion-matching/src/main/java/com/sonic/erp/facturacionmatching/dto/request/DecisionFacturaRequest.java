package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** SCRUM-680/681: devolución o aprobación de la versión vigente de una factura. */
public record DecisionFacturaRequest(
        @NotNull @Positive Integer versionEsperada,
        @Size(max = 1000) String motivo,
        @Size(max = 100) String responsable
) {
}
