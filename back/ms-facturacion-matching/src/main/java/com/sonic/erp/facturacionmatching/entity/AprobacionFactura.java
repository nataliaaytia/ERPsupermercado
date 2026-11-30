package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.time.LocalDateTime;

@Entity
@Table(
        name = "aprobacion_factura",
        uniqueConstraints = {
                @UniqueConstraint(
                        name = "uk_aprobacion_factura_version",
                        columnNames = {"id_factura", "version_factura"}
                )
        }
)
@Getter
@NoArgsConstructor
public class AprobacionFactura {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idAprobacion;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_factura", nullable = false)
    private FacturaProveedor factura;

    @Column(name = "version_factura", nullable = false)
    private Integer versionFactura;

    @Column(nullable = false)
    private LocalDateTime fechaAprobacion;

    @Column(nullable = false, length = 150)
    private String aprobador;

    @Column(nullable = false)
    private Long idValidacionMatching;

    @Column(nullable = false, length = 50)
    private String resultadoMatching;

    public AprobacionFactura(
            FacturaProveedor factura,
            Integer versionFactura,
            LocalDateTime fechaAprobacion,
            String aprobador,
            Long idValidacionMatching,
            String resultadoMatching
    ) {
        this.factura = factura;
        this.versionFactura = versionFactura;
        this.fechaAprobacion = fechaAprobacion;
        this.aprobador = aprobador;
        this.idValidacionMatching = idValidacionMatching;
        this.resultadoMatching = resultadoMatching;
    }
}