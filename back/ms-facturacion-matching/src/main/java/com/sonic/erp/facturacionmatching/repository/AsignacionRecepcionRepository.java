package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.AsignacionRecepcion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface AsignacionRecepcionRepository
        extends JpaRepository<AsignacionRecepcion, Long> {

    List<AsignacionRecepcion> findByFacturaIdFactura(Long idFactura);

    List<AsignacionRecepcion> findByIdRecepcion(Long idRecepcion);

    List<AsignacionRecepcion> findByIdDetalleOrden(Long idDetalleOrden);

    List<AsignacionRecepcion> findByFacturaIdFacturaAndIdDetalleFactura(
            Long idFactura,
            Long idDetalleFactura
    );

    @Query("""
            SELECT COALESCE(SUM(a.cantidadAsignada), 0)
            FROM AsignacionRecepcion a
            WHERE a.idDetalleRecepcion = :idDetalleRecepcion
              AND UPPER(a.estado) IN ('RESERVADA', 'CONFIRMADA')
            """)
    BigDecimal sumarAsignacionesActivasPorDetalleRecepcion(
            @Param("idDetalleRecepcion") Long idDetalleRecepcion
    );

    @Query("""
            SELECT COALESCE(SUM(a.cantidadAsignada), 0)
            FROM AsignacionRecepcion a
            WHERE a.idDetalleOrden = :idDetalleOrden
              AND UPPER(a.estado) IN ('RESERVADA', 'CONFIRMADA')
            """)
    BigDecimal sumarAsignacionesActivasPorDetalleOrden(
            @Param("idDetalleOrden") Long idDetalleOrden
    );

    @Query("""
            SELECT a
            FROM AsignacionRecepcion a
            WHERE a.factura.idFactura = :idFactura
              AND UPPER(a.estado) IN ('RESERVADA', 'CONFIRMADA')
            ORDER BY a.idAsignacion ASC
            """)
    List<AsignacionRecepcion> buscarAsignacionesActivasPorFactura(
            @Param("idFactura") Long idFactura
    );

    boolean existsByFacturaIdFacturaAndIdDetalleFacturaAndIdDetalleRecepcionAndEstadoIgnoreCase(
            Long idFactura,
            Long idDetalleFactura,
            Long idDetalleRecepcion,
            String estado
    );
}