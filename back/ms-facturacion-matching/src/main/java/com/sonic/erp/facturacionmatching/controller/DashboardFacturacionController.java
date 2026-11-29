package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.DashboardKpi06Response;
import com.sonic.erp.facturacionmatching.service.DashboardFacturacionService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/dashboard/facturacion")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class DashboardFacturacionController {

    private final DashboardFacturacionService dashboardService;

    @GetMapping("/kpi-06")
    public ResponseEntity<DashboardKpi06Response> obtenerKpi06(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaDesde,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaHasta,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate fechaCorte,
            @RequestParam(required = false) Long idProveedor,
            @RequestHeader(value = "X-Rol-Usuario", required = false) String rolUsuario) {
        return ResponseEntity.ok(
                dashboardService.calcularKpi06(fechaDesde, fechaHasta, fechaCorte, idProveedor, rolUsuario)
        );
    }
}