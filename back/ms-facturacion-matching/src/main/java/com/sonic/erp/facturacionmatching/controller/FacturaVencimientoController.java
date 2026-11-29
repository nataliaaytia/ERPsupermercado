package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.ProgramarVencimientoRequest;
import com.sonic.erp.facturacionmatching.dto.response.SeguimientoVencimientosResponse;
import com.sonic.erp.facturacionmatching.dto.response.VencimientoFacturaResponse;
import com.sonic.erp.facturacionmatching.service.FacturaVencimientoService;
import com.sonic.erp.facturacionmatching.service.SeguimientoVencimientosService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class FacturaVencimientoController {

    private final FacturaVencimientoService vencimientoService;
    private final SeguimientoVencimientosService seguimientoService;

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

    @GetMapping("/vencimientos")
    public ResponseEntity<SeguimientoVencimientosResponse> consultarVencimientos(
            @RequestParam(required = false) String estadoVencimiento,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaCorte,
            @RequestParam(required = false) Integer diasProximo,
            @RequestParam(required = false) Long idProveedor,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaDesde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaHasta) {
        return ResponseEntity.ok(
                seguimientoService.consultarObligacionesPorVencimiento(
                        estadoVencimiento, fechaCorte, diasProximo, idProveedor, fechaDesde, fechaHasta
                )
        );
    }
}