
package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "gestion_discrepancia")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class GestionDiscrepancia {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idGestion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(nullable = false)
    private Long idDetalleOrden;

    @Column(nullable = false)
    private Long idProducto;

    @Column(nullable = false, length = 1000)
    private String motivo;

    @Column(nullable = false)
    private String responsable;

    @Column(length = 2000)
    private String evidencia;

    @Column(nullable = false)
    private String estado;

    @Column(nullable = false)
    private LocalDateTime fechaRegistro;

    private LocalDateTime fechaCierre;

    @Column(length = 1000)
    private String justificacionCierre;
}
