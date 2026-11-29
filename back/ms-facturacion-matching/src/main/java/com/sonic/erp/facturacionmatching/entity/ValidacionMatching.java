package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "validacion_matching")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ValidacionMatching {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idValidacion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(nullable = false)
    private Long idOrden;

    private LocalDateTime fechaValidacion;

    private Integer versionFactura;

    private Integer intento;

    @Column(precision = 18, scale = 2)
    private BigDecimal totalOrden;

    @Column(precision = 18, scale = 2)
    private BigDecimal totalFacturado;

    private String resultado;

    @Column(length = 1000)
    private String observacion;

    private String responsable;
}