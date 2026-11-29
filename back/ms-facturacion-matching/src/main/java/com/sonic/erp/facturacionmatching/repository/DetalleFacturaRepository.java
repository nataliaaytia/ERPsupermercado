package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface DetalleFacturaRepository extends JpaRepository<DetalleFactura, Long> {
    List<DetalleFactura> findByFacturaIdFactura(Long idFactura);
}