
package com.sonic.erp.facturacionmatching.dto.response;

import java.time.LocalDateTime;

public record GestionDiscrepanciaResponse(
        Long idGestion,
        Long idFactura,
        Long idDetalleOrden,
        Long idProducto,
        String motivo,
        String responsable,
        String evidencia,
        String estado,
        LocalDateTime fechaRegistro,
        LocalDateTime fechaCierre,
        String justificacionCierre
) {
}
