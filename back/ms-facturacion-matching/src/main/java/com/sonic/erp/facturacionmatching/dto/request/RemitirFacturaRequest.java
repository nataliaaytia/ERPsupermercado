package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record RemitirFacturaRequest(
        @NotNull @Positive Integer versionEsperada
) {
}