package com.sonic.erp.facturacionmatching.dto.request;

import jakarta.validation.constraints.NotBlank;
import lombok.Data;
import java.time.LocalDateTime;

@Data
public class RespuestaFacturacionEventoRequest {

    private String responseEventId;

    @NotBlank(message = "El correlationId es obligatorio para correlacionar la solicitud")
    private String correlationId;

    private String eventIdOriginal;

    @NotBlank(message = "El resultado es obligatorio (ACEPTADA o RECHAZADA)")
    private String resultado;

    @NotBlank(message = "El motivo es obligatorio")
    private String motivo;

    private String codigoExternoFacturacion;

    private LocalDateTime fechaRespuestaExterna;
}