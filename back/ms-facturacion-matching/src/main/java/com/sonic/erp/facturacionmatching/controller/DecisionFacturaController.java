package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.DecisionFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ResultadoMatchingRequest;
import com.sonic.erp.facturacionmatching.dto.response.DecisionFacturaResponse;
import com.sonic.erp.facturacionmatching.service.DecisionFacturaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** SCRUM-680, 681 y 682: resultado del matching, devolución y aprobación. */
@RestController
@RequestMapping("/api/facturas")
@RequiredArgsConstructor
public class DecisionFacturaController {

    private final DecisionFacturaService decisiones;

    @PostMapping("/{idFactura}/resultados-matching")
    public DecisionFacturaResponse registrarResultado(
            @PathVariable Long idFactura,
            @Valid @RequestBody ResultadoMatchingRequest datos
    ) {
        return decisiones.registrarResultado(idFactura, datos);
    }

    @PostMapping("/{idFactura}/devolver")
    public DecisionFacturaResponse devolver(
            @PathVariable Long idFactura,
            @Valid @RequestBody DecisionFacturaRequest datos
    ) {
        return decisiones.devolver(idFactura, datos);
    }

    @PostMapping("/{idFactura}/aprobar")
    public DecisionFacturaResponse aprobar(
            @PathVariable Long idFactura,
            @Valid @RequestBody DecisionFacturaRequest datos
    ) {
        return decisiones.aprobar(idFactura, datos);
    }
}
