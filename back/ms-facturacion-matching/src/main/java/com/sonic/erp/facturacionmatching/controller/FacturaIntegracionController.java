package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.EnviarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.EnvioFacturacionResponse;
import com.sonic.erp.facturacionmatching.service.FacturaEnvioService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class FacturaIntegracionController {

    private final FacturaEnvioService facturaEnvioService;

    @PostMapping("/{idFactura}/enviar-facturacion")
    public ResponseEntity<EnvioFacturacionResponse> enviarAFacturacion(
            @PathVariable Long idFactura,
            @RequestBody(required = false) EnviarFacturaRequest request) {
        String usuario = (request != null) ? request.getUsuarioSolicitante() : null;
        return ResponseEntity.ok(facturaEnvioService.transferirFacturaAFacturacion(idFactura, usuario));
    }

    @GetMapping("/{idFactura}/envios-facturacion")
    public ResponseEntity<List<EnvioFacturacionResponse>> obtenerHistorialEnvios(@PathVariable Long idFactura) {
        return ResponseEntity.ok(facturaEnvioService.historialEnvios(idFactura));
    }
}