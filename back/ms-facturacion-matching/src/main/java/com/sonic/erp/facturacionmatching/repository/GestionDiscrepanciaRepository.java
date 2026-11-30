
package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.GestionDiscrepancia;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface GestionDiscrepanciaRepository
        extends JpaRepository<GestionDiscrepancia, Long> {

    List<GestionDiscrepancia> findByFacturaIdFacturaOrderByFechaRegistroDesc(
            Long idFactura
    );

    List<GestionDiscrepancia> findAllByOrderByFechaRegistroDesc();
}
