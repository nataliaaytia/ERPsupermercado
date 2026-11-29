package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.AplicarNotaCreditoRequest;
import com.sonic.erp.facturacionmatching.dto.request.RegistrarNotaCreditoRequest;
import com.sonic.erp.facturacionmatching.dto.response.AplicacionNotaCreditoResponse;
import com.sonic.erp.facturacionmatching.dto.response.NotaCreditoResponse;
import com.sonic.erp.facturacionmatching.service.NotaCreditoAplicacionService;
import com.sonic.erp.facturacionmatching.service.NotaCreditoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/notas-credito")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class NotaCreditoController {

    private final NotaCreditoAplicacionService aplicacionService;
    private final NotaCreditoService notaCreditoService;

    // HU SCRUM-684

    @PostMapping
    public ResponseEntity<NotaCreditoResponse> registrarNotaCredito(
            @Valid @RequestBody RegistrarNotaCreditoRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(notaCreditoService.registrarNotaCredito(request));
    }

    @PatchMapping("/{idNota}/validar")
    public ResponseEntity<NotaCreditoResponse> validarNotaCredito(@PathVariable Long idNota) {
        return ResponseEntity.ok(notaCreditoService.validarNotaCredito(idNota));
    }

    @GetMapping("/factura/{idFactura}")
    public ResponseEntity<List<NotaCreditoResponse>> listarNotasPorFactura(@PathVariable Long idFactura) {
        return ResponseEntity.ok(notaCreditoService.listarPorFactura(idFactura));
    }

    //SCRUM-683

    @PostMapping("/aplicar")
    public ResponseEntity<AplicacionNotaCreditoResponse> aplicarNotaCredito(
            @Valid @RequestBody AplicarNotaCreditoRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        return ResponseEntity.ok(aplicacionService.aplicarNotaCredito(request, idempotencyKey));
    }

    @GetMapping("/movimientos/factura/{idFactura}")
    public ResponseEntity<List<AplicacionNotaCreditoResponse>> obtenerMovimientosPorFactura(
            @PathVariable Long idFactura) {
        return ResponseEntity.ok(aplicacionService.listarMovimientosPorFactura(idFactura));
    }
}