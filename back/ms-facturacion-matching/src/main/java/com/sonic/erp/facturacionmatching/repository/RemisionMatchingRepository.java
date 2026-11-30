package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.RemisionMatching;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface RemisionMatchingRepository extends JpaRepository<RemisionMatching, Long> {

    Optional<RemisionMatching> findByFacturaIdFacturaAndVersionFactura(
            Long idFactura, Integer versionFactura
    );
}