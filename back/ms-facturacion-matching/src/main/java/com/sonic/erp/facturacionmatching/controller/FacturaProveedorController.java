package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.RegistrarFacturaResponse;
import com.sonic.erp.facturacionmatching.service.RegistroFacturaService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.sonic.erp.facturacionmatching.dto.request.ValidarImportesFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.ValidacionImportesFacturaResponse;
import com.sonic.erp.facturacionmatching.service.ImportesFacturaService;

@RestController
@RequestMapping("/api/facturas")
@RequiredArgsConstructor
public class FacturaProveedorController {

    private final RegistroFacturaService registro;
    private final ImportesFacturaService importes;

    @PostMapping
    public ResponseEntity<RegistrarFacturaResponse> registrar(
            @Valid @RequestBody RegistrarFacturaRequest datos
    ) {
        return ResponseEntity.status(HttpStatus.CREATED).body(registro.registrar(datos));
    }

    @PostMapping("/validar-importes")
    public ValidacionImportesFacturaResponse validarImportes(
            @Valid @RequestBody ValidarImportesFacturaRequest datos
    ) {
        return importes.validar(datos);
    }
}