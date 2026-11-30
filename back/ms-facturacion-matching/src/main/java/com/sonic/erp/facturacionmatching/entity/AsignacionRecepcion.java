package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(
        name = "asignacion_recepcion",
        indexes = {
                @Index(name = "idx_asignacion_recepcion", columnList = "id_recepcion"),
                @Index(name = "idx_asignacion_detalle_recepcion", columnList = "id_detalle_recepcion"),
                @Index(name = "idx_asignacion_detalle_orden", columnList = "id_detalle_orden"),
                @Index(name = "idx_asignacion_factura", columnList = "id_factura")
        }
)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class AsignacionRecepcion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idAsignacion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(name = "id_detalle_factura", nullable = false)
    private Long idDetalleFactura;

    @Column(name = "id_detalle_orden", nullable = false)
    private Long idDetalleOrden;

    @Column(name = "id_recepcion", nullable = false)
    private Long idRecepcion;

    @Column(name = "id_detalle_recepcion", nullable = false)
    private Long idDetalleRecepcion;

    @Column(name = "cantidad_asignada", nullable = false, precision = 18, scale = 2)
    private BigDecimal cantidadAsignada;

    @Column(nullable = false, length = 20)
    private String estado;

    @Column(nullable = false)
    private LocalDateTime fechaAsignacion;

    private LocalDateTime fechaLiberacion;

    public AsignacionRecepcion(
            FacturaProveedor factura,
            Long idDetalleFactura,
            Long idDetalleOrden,
            Long idRecepcion,
            Long idDetalleRecepcion,
            BigDecimal cantidadAsignada
    ) {
        this.factura = factura;
        this.idDetalleFactura = idDetalleFactura;
        this.idDetalleOrden = idDetalleOrden;
        this.idRecepcion = idRecepcion;
        this.idDetalleRecepcion = idDetalleRecepcion;
        this.cantidadAsignada = cantidadAsignada;
        this.estado = "RESERVADA";
        this.fechaAsignacion = LocalDateTime.now();
    }

    public void liberar() {
        this.estado = "LIBERADA";
        this.fechaLiberacion = LocalDateTime.now();
    }

    public void confirmar() {
        this.estado = "CONFIRMADA";
    }
}