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
import com.fasterxml.jackson.databind.JsonNode;
import com.sonic.erp.facturacionmatching.dto.request.EditarFacturaRequest;
import com.sonic.erp.facturacionmatching.service.EdicionFacturaService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import com.sonic.erp.facturacionmatching.dto.response.FacturaDetalleResponse;
import com.sonic.erp.facturacionmatching.service.DetalleFacturaService;
import com.sonic.erp.facturacionmatching.dto.response.BusquedaFacturasResponse;
import com.sonic.erp.facturacionmatching.service.BusquedaFacturasService;
import org.springframework.web.bind.annotation.RequestParam;
import com.sonic.erp.facturacionmatching.dto.request.RemitirFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.RemisionMatchingResponse;
import com.sonic.erp.facturacionmatching.service.RemisionMatchingService;

@RestController
@RequestMapping("/api/facturas")
@RequiredArgsConstructor
public class FacturaProveedorController {

    private final RegistroFacturaService registro;
    private final ImportesFacturaService importes;
    private final EdicionFacturaService edicion;
    private final DetalleFacturaService detalle;
    private final BusquedaFacturasService busqueda;
    private final RemisionMatchingService remisiones;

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

    @PutMapping("/{idFactura}")
    public JsonNode editar(
            @PathVariable Long idFactura,
            @Valid @RequestBody EditarFacturaRequest datos
    ) {
        return edicion.editar(idFactura, datos);
    }

    @GetMapping("/{idFactura}/versiones/{version}")
    public JsonNode consultarVersion(
            @PathVariable Long idFactura,
            @PathVariable Integer version
    ) {
        return edicion.consultarVersion(idFactura, version);
    }

    @GetMapping("/{idFactura}")
    public FacturaDetalleResponse consultarDetalle(@PathVariable Long idFactura) {
        return detalle.consultar(idFactura);
    }

    @GetMapping
    public BusquedaFacturasResponse buscar(
            @RequestParam(name = "proveedor", required = false) String proveedor,
            @RequestParam(name = "numero", required = false) String numero,
            @RequestParam(name = "estado", required = false) String estado,
            @RequestParam(name = "pagina", defaultValue = "1") int pagina,
            @RequestParam(name = "tamano", defaultValue = "5") int tamano
    ) {
        return busqueda.buscar(proveedor, numero, estado, pagina, tamano);
    }

    @PostMapping("/{idFactura}/remitir-matching")
    public ResponseEntity<RemisionMatchingResponse> remitirMatching(
            @PathVariable Long idFactura,
            @Valid @RequestBody RemitirFacturaRequest datos
    ) {
        var resultado = remisiones.remitir(idFactura, datos.versionEsperada());
        return ResponseEntity.status(resultado.creada() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(resultado.remision());
    }

    @PostMapping("/{idFactura}/reevaluar-matching")
    public ResponseEntity<RemisionMatchingResponse> reevaluarMatching(
            @PathVariable Long idFactura,
            @Valid @RequestBody RemitirFacturaRequest datos
    ) {
        var resultado = remisiones.remitir(idFactura, datos.versionEsperada());

        return ResponseEntity.status(
                resultado.creada() ? HttpStatus.CREATED : HttpStatus.OK
        ).body(resultado.remision());
    }

    @GetMapping("/{idFactura}/remisiones-matching/{version}")
    public RemisionMatchingResponse consultarRemision(
            @PathVariable Long idFactura,
            @PathVariable Integer version
    ) {
        return remisiones.consultar(idFactura, version);
    }
}