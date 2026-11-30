package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.AprobacionFactura;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AprobacionFacturaRepository
        extends JpaRepository<AprobacionFactura, Long> {

    Optional<AprobacionFactura> findByFacturaIdFacturaAndVersionFactura(
            Long idFactura,
            Integer versionFactura
    );

    boolean existsByFacturaIdFacturaAndVersionFactura(
            Long idFactura,
            Integer versionFactura
    );
}