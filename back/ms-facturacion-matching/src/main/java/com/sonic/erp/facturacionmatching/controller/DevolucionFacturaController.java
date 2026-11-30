
package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.DevolverFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.DevolucionFacturaResponse;
import com.sonic.erp.facturacionmatching.service.DevolucionFacturaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/facturas")
@RequiredArgsConstructor
public class DevolucionFacturaController {

    private final DevolucionFacturaService servicio;

    @PostMapping("/{idFactura}/devolver")
    @ResponseStatus(HttpStatus.CREATED)
    public DevolucionFacturaResponse devolver(
            @PathVariable Long idFactura,
            @Valid @RequestBody DevolverFacturaRequest request
    ) {
        return servicio.devolver(idFactura, request);
    }

    @GetMapping("/{idFactura}/devoluciones")
    public List<DevolucionFacturaResponse> historial(
            @PathVariable Long idFactura
    ) {
        return servicio.historial(idFactura);
    }
}
