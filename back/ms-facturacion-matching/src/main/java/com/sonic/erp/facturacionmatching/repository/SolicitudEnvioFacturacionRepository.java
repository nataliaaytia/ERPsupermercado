package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.SolicitudEnvioFacturacion;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.List;
import java.util.Optional;

public interface SolicitudEnvioFacturacionRepository extends JpaRepository<SolicitudEnvioFacturacion, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM SolicitudEnvioFacturacion s WHERE s.factura.idFactura = :idFactura AND s.versionFactura = :version")
    Optional<SolicitudEnvioFacturacion> findByFacturaAndVersionForUpdate(
            @Param("idFactura") Long idFactura, @Param("version") Integer version);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM SolicitudEnvioFacturacion s WHERE s.correlationId = :correlationId ORDER BY s.idSolicitud DESC")
    List<SolicitudEnvioFacturacion> findByCorrelationIdForUpdate(@Param("correlationId") String correlationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT s FROM SolicitudEnvioFacturacion s WHERE s.eventId = :eventId")
    Optional<SolicitudEnvioFacturacion> findByEventIdForUpdate(@Param("eventId") String eventId);

    List<SolicitudEnvioFacturacion> findByFacturaIdFacturaOrderByFechaCreacionDesc(Long idFactura);
}