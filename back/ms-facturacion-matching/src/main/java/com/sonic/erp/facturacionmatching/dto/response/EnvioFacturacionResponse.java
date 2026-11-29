package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;
import java.time.LocalDateTime;

@Data
@Builder
public class EnvioFacturacionResponse {
    private Long idSolicitud;
    private Long idFactura;
    private String numeroFactura;
    private Integer versionFactura;
    private String eventId;
    private String correlationId;
    private String topicoDestino;
    private String estadoEnvio;
    private String messageIdPubSub;
    private Integer intentos;
    private LocalDateTime fechaCreacion;
    private LocalDateTime fechaPublicacion;
    private boolean reintentoIdempotente;
    private String mensaje;
}