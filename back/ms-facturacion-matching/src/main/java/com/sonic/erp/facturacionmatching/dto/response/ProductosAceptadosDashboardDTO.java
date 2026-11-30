package com.sonic.erp.facturacionmatching.dto.response;

public record ProductosAceptadosDashboardDTO(
        Long productoId,
        String unidadMedida,
        long cantidadAceptada
) {
}