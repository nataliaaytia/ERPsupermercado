
package com.sonic.erp.facturacionmatching.dto.request;

public record GestionDiscrepanciaRequest(
        Long idDetalleOrden,
        Long idProducto,
        String motivo,
        String responsable,
        String evidencia
) {
}
