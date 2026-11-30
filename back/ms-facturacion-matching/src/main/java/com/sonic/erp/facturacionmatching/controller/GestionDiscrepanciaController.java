
package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.GestionDiscrepanciaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ResolverDiscrepanciaRequest;
import com.sonic.erp.facturacionmatching.dto.response.GestionDiscrepanciaResponse;
import com.sonic.erp.facturacionmatching.service.GestionDiscrepanciaService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/gestiones-discrepancias")
@RequiredArgsConstructor
public class GestionDiscrepanciaController {

    private final GestionDiscrepanciaService service;

    @PostMapping("/factura/{idFactura}")
    public GestionDiscrepanciaResponse registrar(
            @PathVariable Long idFactura,
            @RequestBody GestionDiscrepanciaRequest request) {

        return service.registrar(idFactura, request);
    }

    @PutMapping("/{idGestion}/resolver")
    public GestionDiscrepanciaResponse resolver(
            @PathVariable Long idGestion,
            @RequestBody ResolverDiscrepanciaRequest request) {

        return service.resolver(idGestion, request);
    }

    @GetMapping("/factura/{idFactura}")
    public List<GestionDiscrepanciaResponse> consultarPorFactura(
            @PathVariable Long idFactura) {

        return service.consultarPorFactura(idFactura);
    }

    @GetMapping
    public List<GestionDiscrepanciaResponse> consultarTodas() {

        return service.consultarTodas();
    }
}
