
package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.ToleranciaPrecioRequest;
import com.sonic.erp.facturacionmatching.dto.response.ToleranciaPrecioResponse;
import com.sonic.erp.facturacionmatching.service.ToleranciaPrecioService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/tolerancias-precio")
@RequiredArgsConstructor
public class ToleranciaPrecioController {

    private final ToleranciaPrecioService service;

    @PostMapping
    public ToleranciaPrecioResponse registrar(
            @RequestBody ToleranciaPrecioRequest request) {
        return service.registrar(request);
    }

    @GetMapping("/vigente")
    public ToleranciaPrecioResponse consultarVigente() {
        return service.consultarVigente();
    }

    @GetMapping("/historial")
    public List<ToleranciaPrecioResponse> consultarHistorial() {
        return service.consultarHistorial();
    }
}
