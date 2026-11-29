package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.ProgramarVencimientoRequest;
import com.sonic.erp.facturacionmatching.dto.response.VencimientoFacturaResponse;
import com.sonic.erp.facturacionmatching.service.FacturaVencimientoService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class FacturaVencimientoController {

    private final FacturaVencimientoService vencimientoService;

    @PutMapping("/{idFactura}/vencimiento")
    public ResponseEntity<VencimientoFacturaResponse> programarVencimiento(
            @PathVariable Long idFactura,
            @Valid @RequestBody ProgramarVencimientoRequest request) {
        return ResponseEntity.ok(vencimientoService.programarVencimiento(idFactura, request));
    }

    @GetMapping("/{idFactura}/vencimiento/historial")
    public ResponseEntity<List<VencimientoFacturaResponse>> obtenerHistorialVencimiento(
            @PathVariable Long idFactura) {
        return ResponseEntity.ok(vencimientoService.obtenerHistorialVencimientos(idFactura));
    }
}