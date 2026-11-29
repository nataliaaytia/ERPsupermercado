package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "factura_proveedor")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class FacturaProveedor {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idFactura;

    @Column(nullable = false)
    private Long idOrden;

    @Column(nullable = false)
    private Long idProveedor;

    @Column(nullable = false)
    private String numero;

    private String nitProveedor;

    private String razonSocialProveedor;

    @Column(nullable = false)
    private LocalDate fechaEmision;

    private LocalDateTime fechaRegistro;

    private String condicionPago;

    private String moneda;

    @Column(precision = 18, scale = 2)
    private BigDecimal montoTotal;

    @Column(precision = 18, scale = 2)
    private BigDecimal montoDeclarado;

    @Column(precision = 18, scale = 2)
    private BigDecimal saldoPendiente;

    private String estado;

    @Column(length = 1000)
    private String observacion;

    private Integer version = 1;

    private LocalDate fechaVencimiento;

    private LocalDateTime fechaEnvioPagos;

    public BigDecimal getSaldoEfectivo() {
        return saldoPendiente != null ? saldoPendiente : (montoTotal != null ? montoTotal : BigDecimal.ZERO);
    }
}