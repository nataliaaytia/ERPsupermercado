package com.sonic.erp.facturacionmatching.dto.request;

import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest.Linea;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record EditarFacturaRequest(
        @NotNull @Positive Integer versionEsperada,
        @NotBlank @Pattern(regexp = "[A-Za-z0-9-]{3,20}") String numeroFactura,
        @NotNull LocalDate fechaEmision,
        @NotBlank @Size(max = 255) String condicionPago,
        @NotNull @Positive @Digits(integer = 16, fraction = 2) BigDecimal totalDeclarado,
        @NotEmpty List<@NotNull @Valid Linea> detalles
) {
    public EditarFacturaRequest {
        if (numeroFactura != null) {
            numeroFactura = numeroFactura.strip();
        }
    }
}