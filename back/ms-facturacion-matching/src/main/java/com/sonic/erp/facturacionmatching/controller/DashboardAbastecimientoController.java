package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.service.DashboardAbastecimientoService;
import com.sonic.erp.facturacionmatching.service.DashboardAbastecimientoService.Respuesta;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/dashboard/abastecimiento")
@RequiredArgsConstructor
public class DashboardAbastecimientoController {

    private final DashboardAbastecimientoService dashboard;

    @GetMapping
    public Respuesta consultar(
            @RequestParam("desde")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate desde,
            @RequestParam("hasta")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate hasta,
            @RequestParam("corte")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate corte
    ) {
        return dashboard.consultar(desde, hasta, corte);
    }
}