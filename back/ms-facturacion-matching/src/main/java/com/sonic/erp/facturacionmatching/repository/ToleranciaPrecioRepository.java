
package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.ToleranciaPrecio;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ToleranciaPrecioRepository extends JpaRepository<ToleranciaPrecio, Long> {

    Optional<ToleranciaPrecio> findTopByOrderByVersionDesc();

    Optional<ToleranciaPrecio> findTopByVigenteTrueOrderByVersionDesc();

    List<ToleranciaPrecio> findAllByOrderByVersionDesc();
}
