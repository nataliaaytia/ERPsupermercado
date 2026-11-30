package com.sonic.erp.ordenesdecompra.controller;

import com.sonic.erp.ordenesdecompra.service.MovimientosAbastecimientoRecepcionService;
import com.sonic.erp.ordenesdecompra.service.MovimientosAbastecimientoRecepcionService.Movimiento;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/recepciones/abastecimiento")
@RequiredArgsConstructor
public class MovimientosAbastecimientoRecepcionController {

    private final MovimientosAbastecimientoRecepcionService servicio;

    @GetMapping("/movimientos")
    public List<Movimiento> consultar(
            @RequestParam("idOrden") Long idOrden,
            @RequestParam("corte")
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate corte
    ) {
        return servicio.consultar(idOrden, corte);
    }
}