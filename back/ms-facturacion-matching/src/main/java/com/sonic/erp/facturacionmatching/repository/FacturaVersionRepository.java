package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.FacturaVersion;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface FacturaVersionRepository extends JpaRepository<FacturaVersion, Long> {

    Optional<FacturaVersion> findByFacturaIdFacturaAndVersion(Long idFactura, Integer version);
}