package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.HistorialAjustesObligacionResponse;
import com.sonic.erp.facturacionmatching.service.HistorialAjustesService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class HistorialAjustesController {

    private final HistorialAjustesService historialAjustesService;

    @GetMapping("/{idFactura}/historial-ajustes")
    public ResponseEntity<HistorialAjustesObligacionResponse> consultarHistorialAjustes(
            @PathVariable Long idFactura,
            @RequestHeader(value = "X-Rol-Usuario", required = false) String rolUsuario) {
        return ResponseEntity.ok(historialAjustesService.consultarHistorialAjustes(idFactura, rolUsuario));
    }
}