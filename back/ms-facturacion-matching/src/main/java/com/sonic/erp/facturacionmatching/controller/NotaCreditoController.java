package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.AplicarNotaCreditoRequest;
import com.sonic.erp.facturacionmatching.dto.response.AplicacionNotaCreditoResponse;
import com.sonic.erp.facturacionmatching.service.NotaCreditoAplicacionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/notas-credito")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class NotaCreditoController {

    private final NotaCreditoAplicacionService aplicacionService;

    @PostMapping("/aplicar")
    public ResponseEntity<AplicacionNotaCreditoResponse> aplicarNotaCredito(
            @Valid @RequestBody AplicarNotaCreditoRequest request,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey) {
        AplicacionNotaCreditoResponse response = aplicacionService.aplicarNotaCredito(request, idempotencyKey);
        return ResponseEntity.ok(response);
    }

    @GetMapping("/movimientos/factura/{idFactura}")
    public ResponseEntity<List<AplicacionNotaCreditoResponse>> obtenerMovimientosPorFactura(
            @PathVariable Long idFactura) {
        return ResponseEntity.ok(aplicacionService.listarMovimientosPorFactura(idFactura));
    }
}