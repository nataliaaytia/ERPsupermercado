package com.sonic.erp.facturacionmatching.repository;

import com.sonic.erp.facturacionmatching.entity.RespuestaFacturacion;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface RespuestaFacturacionRepository extends JpaRepository<RespuestaFacturacion, Long> {

    Optional<RespuestaFacturacion> findByResponseEventId(String responseEventId);

    Optional<RespuestaFacturacion> findBySolicitudEnvioIdSolicitud(Long idSolicitud);

    List<RespuestaFacturacion> findByFacturaIdFacturaOrderByFechaRecepcionErpDesc(Long idFactura);
}