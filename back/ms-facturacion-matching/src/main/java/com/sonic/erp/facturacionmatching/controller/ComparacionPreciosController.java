package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.ComparacionPreciosResponse;
import com.sonic.erp.facturacionmatching.service.ComparacionPreciosService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/matching")
@RequiredArgsConstructor
public class ComparacionPreciosController {

    private final ComparacionPreciosService comparacionPreciosService;

    @GetMapping("/facturas/{idFactura}/comparacion-precios")
    public ResponseEntity<ComparacionPreciosResponse> compararPrecios(
            @PathVariable Long idFactura
    ) {
        return ResponseEntity.ok(
                comparacionPreciosService.comparar(idFactura)
        );
    }
}