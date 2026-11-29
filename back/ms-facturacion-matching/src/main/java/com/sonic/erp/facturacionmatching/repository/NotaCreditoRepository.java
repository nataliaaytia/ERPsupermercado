package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.NotaCredito;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface NotaCreditoRepository extends JpaRepository<NotaCredito, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT n FROM NotaCredito n WHERE n.idNota = :id")
    Optional<NotaCredito> findByIdForUpdate(@Param("id") Long id);

    List<NotaCredito> findByFacturaIdFactura(Long idFactura);

    boolean existsByIdProveedorAndNumeroIgnoreCase(Long idProveedor, String numero);
}