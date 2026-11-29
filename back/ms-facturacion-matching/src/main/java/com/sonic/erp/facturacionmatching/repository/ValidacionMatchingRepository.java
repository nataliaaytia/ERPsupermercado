package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface ValidacionMatchingRepository extends JpaRepository<ValidacionMatching, Long> {
    Optional<ValidacionMatching> findTopByFacturaIdFacturaAndVersionFacturaOrderByFechaValidacionDesc(
            Long idFactura, Integer versionFactura);
}