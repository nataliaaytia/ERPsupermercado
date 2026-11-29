package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class AplicarNotaCreditoRequest {

    @NotNull(message = "El idNota es obligatorio")
    private Long idNota;

    private String usuarioResponsable;

    private String observacion;
}