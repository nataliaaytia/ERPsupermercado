package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.MovimientoAjusteSaldo;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface MovimientoAjusteSaldoRepository extends JpaRepository<MovimientoAjusteSaldo, Long> {

    Optional<MovimientoAjusteSaldo> findByNotaCreditoIdNota(Long idNota);

    Optional<MovimientoAjusteSaldo> findByClaveIdempotencia(String claveIdempotencia);

    List<MovimientoAjusteSaldo> findByFacturaIdFacturaOrderByFechaAplicacionDesc(Long idFactura);
}