package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
public class RegistrarNotaCreditoRequest {

    @NotNull(message = "El idFactura es obligatorio")
    private Long idFactura;

    private Long idDevolucion;

    @NotBlank(message = "El número de nota de crédito es obligatorio")
    private String numero;

    @NotNull(message = "La fecha de la nota es obligatoria")
    private LocalDate fecha;

    @NotBlank(message = "El motivo es obligatorio")
    private String motivo;

    @NotNull(message = "El monto es obligatorio")
    @DecimalMin(value = "0.01", message = "El monto debe ser mayor a cero")
    private BigDecimal monto;
}