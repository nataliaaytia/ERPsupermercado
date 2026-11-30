package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.DevolucionFactura;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DevolucionFacturaRepository
        extends JpaRepository<DevolucionFactura, Long> {

    List<DevolucionFactura> findByFacturaIdFacturaOrderByFechaDevolucionDesc(
            Long idFactura
    );

    boolean existsByFacturaIdFacturaAndVersionFactura(
            Long idFactura,
            Integer versionFactura
    );
}