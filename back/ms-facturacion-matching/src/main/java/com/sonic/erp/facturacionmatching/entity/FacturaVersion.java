package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "factura_version",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_factura_version",
                columnNames = {"id_factura", "version"}
        )
)
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class FacturaVersion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idVersion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(nullable = false)
    private Integer version;

    @Column(nullable = false, columnDefinition = "text")
    private String contenido;

    @Column(nullable = false)
    private LocalDateTime fechaArchivo;

    public FacturaVersion(
            FacturaProveedor factura,
            Integer version,
            String contenido,
            LocalDateTime fechaArchivo
    ) {
        this.factura = factura;
        this.version = version;
        this.contenido = contenido;
        this.fechaArchivo = fechaArchivo;
    }
}