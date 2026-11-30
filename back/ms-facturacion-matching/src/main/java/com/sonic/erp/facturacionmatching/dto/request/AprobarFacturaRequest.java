package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Getter;
import lombok.Setter;

@Getter
@Setter
public class AprobarFacturaRequest {

    @NotNull(message = "La versión de la factura es obligatoria")
    private Integer versionFactura;
}