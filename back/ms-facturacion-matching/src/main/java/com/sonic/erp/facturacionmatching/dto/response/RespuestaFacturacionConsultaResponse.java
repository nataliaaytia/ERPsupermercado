package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Data
@Builder
public class RespuestaFacturacionConsultaResponse {
    // resultado de la respuesta de facturacion
    private Long idRespuesta;
    private String responseEventId;
    private String resultado;
    private String motivo;
    private String codigoExternoFacturacion;
    private LocalDateTime fechaRespuestaExterna;
    private LocalDateTime fechaRecepcionErp;

    // correlacion con la solicitud de envio
    private Long idSolicitud;
    private String eventIdOriginal;
    private String correlationId;
    private String estadoSolicitud;

    // trazabilidad hasta la factura original
    private Long idFactura;
    private String numeroFactura;
    private Integer versionFactura;
    private Long idOrden;
    private String razonSocialProveedor;
    private BigDecimal montoTotalFactura;
    private BigDecimal saldoPendienteFactura;
    private String estadoActualFactura;

    private boolean idempotente;
    private String mensaje;
}