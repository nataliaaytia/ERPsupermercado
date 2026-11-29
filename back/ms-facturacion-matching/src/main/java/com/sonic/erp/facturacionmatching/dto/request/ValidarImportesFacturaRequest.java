package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.PositiveOrZero;
import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest.Linea;

import java.math.BigDecimal;
import java.util.List;

public record ValidarImportesFacturaRequest(
        @Pattern(regexp = "BOB") String moneda,
        @PositiveOrZero @Digits(integer = 16, fraction = 2) BigDecimal totalDeclarado,
        @NotEmpty List<@NotNull @Valid Linea> detalles
) {
}