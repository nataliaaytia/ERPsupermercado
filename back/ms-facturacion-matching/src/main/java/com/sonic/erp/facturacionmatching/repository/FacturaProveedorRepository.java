package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;

public interface FacturaProveedorRepository extends JpaRepository<FacturaProveedor, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM FacturaProveedor f WHERE f.idFactura = :id")
    Optional<FacturaProveedor> findByIdForUpdate(@Param("id") Long id);
}