package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RegistrarFacturaRequest(
        @NotNull @Positive Long idOrden,
        @NotNull @Positive Long idProveedor,
        @NotBlank @Pattern(regexp = "[A-Za-z0-9-]{3,20}") String numeroFactura,
        @NotNull LocalDate fechaEmision,
        @NotBlank @Size(max = 255) String condicionPago,
        @Pattern(regexp = "BOB") String moneda,
        @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal totalDeclarado,
        @NotEmpty List<@NotNull @Valid Linea> detalles
) {
    public RegistrarFacturaRequest {
        if (numeroFactura != null) {
            numeroFactura = numeroFactura.strip();
        }
    }

    public record Linea(
            @NotNull @Positive Long idDetalleOrden,
            @NotNull @Positive Integer cantidad,
            @NotNull @Positive @Digits(integer = 16, fraction = 2) BigDecimal precioUnitario,
            @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal descuento,
            @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal impuestoAdicional
    ) {
    }
}