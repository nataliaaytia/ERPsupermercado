package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface ValidacionMatchingRepository extends JpaRepository<ValidacionMatching, Long> {

    Optional<ValidacionMatching> findTopByFacturaIdFacturaAndVersionFacturaOrderByFechaValidacionDesc(
            Long idFactura, Integer versionFactura);

    Optional<ValidacionMatching> findTopByFacturaIdFacturaAndVersionFacturaOrderByIdValidacionDesc(
            Long idFactura, Integer versionFactura);

    Optional<ValidacionMatching> findFirstByFacturaIdFacturaAndVersionFacturaAndIntentoAndResultadoIn(
            Long idFactura, Integer versionFactura, Integer intento, List<String> resultados);

    @Query("""
            SELECT v FROM ValidacionMatching v
            JOIN FETCH v.factura f
            WHERE UPPER(f.estado) <> 'ANULADA'
              AND v.fechaValidacion <= :fechaCorteFinDia
              AND (:idProveedor IS NULL OR f.idProveedor = :idProveedor)
            ORDER BY f.idFactura ASC, v.versionFactura DESC, v.intento DESC NULLS LAST, v.idValidacion DESC
            """)
    List<ValidacionMatching> buscarEvaluacionesHastaCorte(
            @Param("fechaCorteFinDia") LocalDateTime fechaCorteFinDia,
            @Param("idProveedor") Long idProveedor
    );
}