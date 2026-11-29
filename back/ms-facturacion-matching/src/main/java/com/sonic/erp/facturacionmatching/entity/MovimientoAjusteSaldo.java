package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "movimiento_ajuste_saldo")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class MovimientoAjusteSaldo {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idMovimiento;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_nota", nullable = false, unique = true)
    private NotaCredito notaCredito;

    @Column(name = "clave_idempotencia", nullable = false,unique = true, length = 120)
    private String claveIdempotencia;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal saldoAnterior;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal montoDescontado;

    @Column(nullable = false, precision = 18, scale = 2)
    private BigDecimal saldoNuevo;

    @Column(nullable = false)
    private LocalDateTime fechaAplicacion;

    private String usuarioResponsable;

    @Column(length = 500)
    private String observacion;
}