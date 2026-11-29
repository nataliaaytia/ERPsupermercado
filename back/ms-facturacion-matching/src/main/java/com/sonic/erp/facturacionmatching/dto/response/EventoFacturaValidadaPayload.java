package com.sonic.erp.facturacionmatching.dto.response;

import lombok.Builder;
import lombok.Data;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Data
@Builder
public class EventoFacturaValidadaPayload {
    private String eventId;
    private String correlationId;
    private String tipoEvento;
    private String origen;
    private LocalDateTime fechaEvento;

    private Long idFactura;
    private Integer versionFactura;
    private Long idOrden;
    private String numeroFactura;
    private Long idProveedor;
    private String nitProveedor;
    private String razonSocialProveedor;
    private LocalDate fechaEmision;
    private LocalDate fechaVencimiento;
    private String condicionPago;
    private String moneda;
    private BigDecimal montoTotal;
    private BigDecimal saldoPendiente;
    private String estadoFactura;

    private Long idValidacion;
    private String resultadoValidacion;
    private LocalDateTime fechaValidacion;
    private String responsableValidacion;

    private List<DetalleItemPayload> detalles;

    @Data
    @Builder
    public static class DetalleItemPayload {
        private Long idDetalle;
        private Long idDetalleOrden;
        private Long idProducto;
        private String descripcion;
        private Integer cantidad;
        private BigDecimal precio;
        private BigDecimal descuento;
        private BigDecimal impuestoAdicional;
        private BigDecimal subtotal;
    }
}