
package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "devoluciones_factura")
@Getter
@Setter
public class DevolucionFactura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idDevolucion;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(nullable = false, length = 1000)
    private String motivo;

    @Column(nullable = false)
    private Integer versionFactura;

    @Column(nullable = false)
    private LocalDateTime fechaDevolucion;

    @Column(length = 100)
    private String responsable;

    @PrePersist
    public void prePersist() {
        if (fechaDevolucion == null) {
            fechaDevolucion = LocalDateTime.now();
        }
    }
}
