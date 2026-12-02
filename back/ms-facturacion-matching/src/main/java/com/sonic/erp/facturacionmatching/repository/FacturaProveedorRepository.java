package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

public interface FacturaProveedorRepository
        extends JpaRepository<FacturaProveedor, Long>, JpaSpecificationExecutor<FacturaProveedor> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT f FROM FacturaProveedor f WHERE f.idFactura = :id")
    Optional<FacturaProveedor> findByIdForUpdate(@Param("id") Long id);

    @Query(value = """
            SELECT f.*
            FROM factura_proveedor f
            WHERE f.id_proveedor = :idProveedor
              AND UPPER(BTRIM(f.numero)) = UPPER(BTRIM(:numero))
            """, nativeQuery = true)
    Optional<FacturaProveedor> buscarPorProveedorYNumeroNormalizado(
            @Param("idProveedor") Long idProveedor,
            @Param("numero") String numero
    );

    @Query("""
            SELECT f FROM FacturaProveedor f
            WHERE UPPER(f.estado) NOT IN ('ANULADA', 'SALDADA', 'BORRADOR', 'RECHAZADA', 'RECHAZADA_FACTURACION')
              AND COALESCE(f.saldoPendiente, f.montoTotal) > 0
              AND (:idProveedor IS NULL OR f.idProveedor = :idProveedor)
              AND (:fechaDesde IS NULL OR f.fechaVencimiento >= :fechaDesde)
              AND (:fechaHasta IS NULL OR f.fechaVencimiento <= :fechaHasta)
            ORDER BY f.fechaVencimiento ASC NULLS LAST, f.idFactura ASC
            """)
    List<FacturaProveedor> buscarObligacionesConSaldoVigentes(
            @Param("idProveedor") Long idProveedor,
            @Param("fechaDesde") LocalDate fechaDesde,
            @Param("fechaHasta") LocalDate fechaHasta
    );
}