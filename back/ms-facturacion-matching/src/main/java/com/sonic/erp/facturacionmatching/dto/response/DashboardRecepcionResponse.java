package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDate;
import java.util.List;

public record DashboardRecepcionResponse(
        LocalDate desde,
        LocalDate hasta,
        int totalRecepcionesAutorizadas,
        int recepcionesConformes,
        double porcentajeRecepcionesConformes,
        long totalProductosAceptados,
        List<ProductosAceptadosDashboardDTO> productosAceptados,
        List<InspeccionDashboardDTO> detalleRecepciones
) {
}