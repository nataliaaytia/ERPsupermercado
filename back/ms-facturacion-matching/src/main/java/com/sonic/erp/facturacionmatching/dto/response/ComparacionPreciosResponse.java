package com.sonic.erp.facturacionmatching.dto.response;

import java.util.List;

public record ComparacionPreciosResponse(
        Long idFactura,
        Long idOrden,
        int totalLineas,
        int lineasConDiferencias,
        boolean conforme,
        List<DiferenciaPrecioDTO> diferencias
) {
}