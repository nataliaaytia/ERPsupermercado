package com.sonic.erp.facturacionmatching.dto.response;

import java.util.List;

public record DiscrepanciasCantidadResponse(
        Long idFactura,
        Long idOrden,
        int totalLineas,
        int lineasConDiferencias,
        int lineasConProductoAjeno,
        boolean conforme,
        List<DiscrepanciaCantidadDTO> discrepancias
) {
}