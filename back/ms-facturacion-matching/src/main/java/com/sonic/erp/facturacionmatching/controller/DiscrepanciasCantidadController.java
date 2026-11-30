package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.DiscrepanciasCantidadResponse;
import com.sonic.erp.facturacionmatching.service.DiscrepanciasCantidadService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matching")
@RequiredArgsConstructor
public class DiscrepanciasCantidadController {

    private final DiscrepanciasCantidadService
            discrepanciasCantidadService;

    @GetMapping("/facturas/{idFactura}/discrepancias-cantidad")
    public ResponseEntity<DiscrepanciasCantidadResponse> analizar(
            @PathVariable Long idFactura
    ) {
        return ResponseEntity.ok(
                discrepanciasCantidadService.analizar(idFactura)
        );
    }
}