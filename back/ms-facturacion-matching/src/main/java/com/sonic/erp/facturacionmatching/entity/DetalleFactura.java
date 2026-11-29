package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;

@Entity
@Table(name = "detalle_factura")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DetalleFactura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idDetalle;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(nullable = false)
    private Long idDetalleOrden;

    @Column(nullable = false)
    private Long idProducto;

    private String descripcion;

    @Column(nullable = false)
    private Integer cantidad;

    @Column(precision = 18, scale = 2)
    private BigDecimal precio;

    @Column(precision = 18, scale = 2)
    private BigDecimal descuento = BigDecimal.ZERO;

    @Column(precision = 18, scale = 2)
    private BigDecimal impuestoAdicional = BigDecimal.ZERO;

    @Column(precision = 18, scale = 2)
    private BigDecimal subtotal;
}