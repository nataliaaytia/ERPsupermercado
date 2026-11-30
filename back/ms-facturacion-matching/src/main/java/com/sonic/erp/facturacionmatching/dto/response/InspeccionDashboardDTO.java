package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDate;

public record InspeccionDashboardDTO(
        Long idRecepcion,
        Long idDetalleRecepcion,
        Long idProducto,
        LocalDate fechaRecepcion,
        String estadoRecepcion,
        int cantidadRecibida,
        int cantidadAceptada,
        int cantidadRechazada,
        String observacion
) {
}