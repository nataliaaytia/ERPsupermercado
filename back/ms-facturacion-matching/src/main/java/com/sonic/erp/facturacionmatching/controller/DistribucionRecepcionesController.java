package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.response.DistribucionRecepcionDTO;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.service.DistribucionRecepcionesService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/distribucion-recepciones")
@CrossOrigin(origins = "*")
public class DistribucionRecepcionesController {

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final DistribucionRecepcionesService distribucion;

    public DistribucionRecepcionesController(
            FacturaProveedorRepository facturas,
            DetalleFacturaRepository detalles,
            DistribucionRecepcionesService distribucion
    ) {
        this.facturas = facturas;
        this.detalles = detalles;
        this.distribucion = distribucion;
    }

    @PostMapping("/{idFactura}")
    public ResponseEntity<List<DistribucionRecepcionDTO>> distribuir(
            @PathVariable Long idFactura
    ) {
        FacturaProveedor factura = facturas.findById(idFactura)
                .orElseThrow(() ->
                        new IllegalArgumentException(
                                "No se encontró la factura con ID " + idFactura
                        )
                );

        List<DistribucionRecepcionDTO> resultado =
                distribucion.distribuirFactura(
                        factura,
                        detalles.findByFacturaIdFactura(idFactura)
                );

        return ResponseEntity.ok(resultado);
    }
}