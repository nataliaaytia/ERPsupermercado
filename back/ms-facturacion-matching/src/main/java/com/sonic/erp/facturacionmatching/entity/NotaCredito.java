package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "nota_credito")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class NotaCredito {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idNota;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    private String numero;

    @Column(nullable = false)
    private LocalDate fecha;

    @Column(length = 1000)
    private String motivo;

    @Column(precision = 18, scale = 2)
    private BigDecimal monto;

    private String estado;
}