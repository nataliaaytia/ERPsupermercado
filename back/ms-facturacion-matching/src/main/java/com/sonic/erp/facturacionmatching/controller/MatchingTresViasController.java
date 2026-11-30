
package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.MatchingTresViasResponse;
import com.sonic.erp.facturacionmatching.service.MatchingTresViasService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/facturas")
@RequiredArgsConstructor
@CrossOrigin(origins = "*")
public class MatchingTresViasController {

    private final MatchingTresViasService matchingService;

    @PostMapping("/{idFactura}/matching/ejecutar")
    public ResponseEntity<MatchingTresViasResponse> ejecutarMatching(
            @PathVariable Long idFactura) {

        return ResponseEntity.ok(
                matchingService.ejecutar(idFactura)
        );
    }
}
