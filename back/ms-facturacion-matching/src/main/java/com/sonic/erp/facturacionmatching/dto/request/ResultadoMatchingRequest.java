package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/** SCRUM-682: resultado de un matching de tres vías para una versión de la factura. */
public record ResultadoMatchingRequest(
        @NotNull @Positive Integer versionFactura,
        @NotNull @Positive Integer intento,
        @NotNull Boolean conforme,
        @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal totalOrden,
        @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal totalFacturado,
        @Size(max = 1000) String observacion,
        @Size(max = 100) String responsable
) {
}
