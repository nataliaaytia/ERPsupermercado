package com.sonic.erp.ordenesdecompra.repository;

import com.sonic.erp.ordenesdecompra.entity.MovimientoRecepcionAbastecimiento;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MovimientoRecepcionAbastecimientoRepository
        extends JpaRepository<MovimientoRecepcionAbastecimiento, Long> {

    boolean existsByIdRecepcion(Long idRecepcion);

    List<MovimientoRecepcionAbastecimiento> findByIdOrdenOrderByFechaAscIdMovimientoAsc(
            Long idOrden
    );
}