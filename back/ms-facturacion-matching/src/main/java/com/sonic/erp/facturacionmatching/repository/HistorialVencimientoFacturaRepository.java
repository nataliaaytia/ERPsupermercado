package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.HistorialVencimientoFactura;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface HistorialVencimientoFacturaRepository extends JpaRepository<HistorialVencimientoFactura, Long> {
    List<HistorialVencimientoFactura> findByFacturaIdFacturaOrderByFechaCambioDesc(Long idFactura);
}