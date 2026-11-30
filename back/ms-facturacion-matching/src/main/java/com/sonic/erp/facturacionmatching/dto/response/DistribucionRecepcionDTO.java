package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record DistribucionRecepcionDTO(
        Long idFactura,
        Long idDetalleFactura,
        Long idDetalleOrden,
        Long productoId,
        BigDecimal cantidadSolicitada,
        BigDecimal cantidadDistribuida,
        List<AsignacionDTO> asignaciones
) {
    public record AsignacionDTO(
            Long idRecepcion,
            Long idDetalleRecepcion,
            BigDecimal cantidadAsignada
    ) {
    }
}