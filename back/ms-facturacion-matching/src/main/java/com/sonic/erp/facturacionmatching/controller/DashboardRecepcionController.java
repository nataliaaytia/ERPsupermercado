package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.DashboardRecepcionResponse;
import com.sonic.erp.facturacionmatching.service.DashboardRecepcionService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/matching/dashboard-recepciones")
@RequiredArgsConstructor
public class DashboardRecepcionController {

    private final DashboardRecepcionService dashboardService;

    @GetMapping
    public ResponseEntity<DashboardRecepcionResponse> consultar(
            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate desde,

            @RequestParam(required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE)
            LocalDate hasta
    ) {
        return ResponseEntity.ok(
                dashboardService.consultar(desde, hasta)
        );
    }
}