package com.sonic.erp.facturacionmatching.dto.response;

import java.math.BigDecimal;

public record RecepcionDisponibleDTO(
        Long idRecepcion,
        Long idDetalleRecepcion,
        Long idOrden,
        Long productoId,
        Integer cantidadAceptada,
        BigDecimal cantidadDisponible,
        String estadoRecepcion
) {
}