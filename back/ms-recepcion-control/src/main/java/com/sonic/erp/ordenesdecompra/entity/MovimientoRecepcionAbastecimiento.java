package com.sonic.erp.ordenesdecompra.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Entity
@Table(name = "movimiento_recepcion_abastecimiento")
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class MovimientoRecepcionAbastecimiento {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idMovimiento;

    @Column(nullable = false)
    private Long idRecepcion;

    @Column(nullable = false)
    private Long idOrden;

    @Column(nullable = false)
    private Long productoId;

    @Column(nullable = false)
    private LocalDate fecha;

    @Column(nullable = false)
    private Integer cantidadNeta;

    public MovimientoRecepcionAbastecimiento(
            Long idRecepcion, Long idOrden, Long productoId,
            LocalDate fecha, Integer cantidadNeta
    ) {
        this.idRecepcion = idRecepcion;
        this.idOrden = idOrden;
        this.productoId = productoId;
        this.fecha = fecha;
        this.cantidadNeta = cantidadNeta;
    }
}