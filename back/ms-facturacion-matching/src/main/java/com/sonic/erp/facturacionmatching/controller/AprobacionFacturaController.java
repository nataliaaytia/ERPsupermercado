package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.AprobarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.AprobacionFacturaResponse;
import com.sonic.erp.facturacionmatching.service.AprobacionFacturaService;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
public class AprobacionFacturaController {

    private final AprobacionFacturaService servicio;

    public AprobacionFacturaController(AprobacionFacturaService servicio) {
        this.servicio = servicio;
    }

    @PostMapping("/{idFactura}/aprobar")
    public ResponseEntity<AprobacionFacturaResponse> aprobar(
            @PathVariable Long idFactura,
            @Valid @RequestBody AprobarFacturaRequest request
    ) {

        AprobacionFacturaResponse respuesta =
                servicio.aprobar(idFactura, request.getVersionFactura());

        return ResponseEntity.ok(respuesta);
    }

    @GetMapping("/{idFactura}/aprobacion")
    public ResponseEntity<AprobacionFacturaResponse> consultarAprobacion(
            @PathVariable Long idFactura,
            @RequestParam Integer versionFactura
    ) {

        AprobacionFacturaResponse respuesta =
                servicio.consultar(idFactura, versionFactura);

        return ResponseEntity.ok(respuesta);
    }
}