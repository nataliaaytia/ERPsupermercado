package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.LocalDate;

@Data
public class ProgramarVencimientoRequest {

    @NotBlank(message = "La condición de pago es obligatoria")
    private String condicionPago;

    private LocalDate fechaVencimientoManual;

    @NotBlank(message = "El usuario responsable es obligatorio")
    private String usuarioResponsable;

    private String motivo;
}