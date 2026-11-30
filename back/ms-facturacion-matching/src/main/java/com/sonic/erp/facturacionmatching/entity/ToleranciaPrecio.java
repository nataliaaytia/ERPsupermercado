
package com.sonic.erp.facturacionmatching.entity;

import jakarta.persistence.*;
import lombok.*;
import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "tolerancia_precio")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class ToleranciaPrecio {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idTolerancia;

    @Column(nullable = false)
    private String tipo;

    @Column(nullable = false, precision = 18, scale = 4)
    private BigDecimal valor;

    @Column(nullable = false)
    private Integer version;

    @Column(nullable = false)
    private String usuario;

    @Column(nullable = false)
    private LocalDateTime fechaRegistro;

    @Column(nullable = false)
    private Boolean vigente;
}
