package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Entity
@Table(name = "historial_vencimiento_factura")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class HistorialVencimientoFactura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idHistorial;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(name = "condicion_pago_anterior", length = 50)
    private String condicionPagoAnterior;

    @Column(name = "condicion_pago_nueva", nullable = false, length = 50)
    private String condicionPagoNueva;

    @Column(name = "fecha_vencimiento_anterior")
    private LocalDate fechaVencimientoAnterior;

    @Column(name = "fecha_vencimiento_nueva", nullable = false)
    private LocalDate fechaVencimientoNueva;

    @Column(name = "tipo_programacion", nullable = false, length = 30)
    private String tipoProgramacion; // CALCULADA, AUTORIZADA_MANUAL

    @Column(length = 500)
    private String motivo;

    @Column(name = "usuario_responsable", nullable = false, length = 100)
    private String usuarioResponsable;

    @Column(name = "fecha_cambio", nullable = false)
    private LocalDateTime fechaCambio;
}