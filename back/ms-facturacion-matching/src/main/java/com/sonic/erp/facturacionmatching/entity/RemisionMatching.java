package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "remision_matching",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_remision_matching_factura_version",
                columnNames = {"id_factura", "version_factura"}
        )
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class RemisionMatching {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idRemision;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(name = "version_factura", nullable = false)
    private Integer versionFactura;

    @Column(nullable = false)
    private LocalDateTime fechaRemision;

    @Column(nullable = false, columnDefinition = "text")
    private String contenido;

    public RemisionMatching(
            FacturaProveedor factura, Integer versionFactura,
            LocalDateTime fechaRemision, String contenido
    ) {
        this.factura = factura;
        this.versionFactura = versionFactura;
        this.fechaRemision = fechaRemision;
        this.contenido = contenido;
    }
}