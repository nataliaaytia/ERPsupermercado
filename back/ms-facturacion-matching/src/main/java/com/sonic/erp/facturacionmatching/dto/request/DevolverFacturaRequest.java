package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DevolverFacturaRequest(

        @NotBlank(message = "El motivo de devolución es obligatorio.")
        @Size(max = 1000, message = "El motivo no puede superar los 1000 caracteres.")
        String motivo

) {
}