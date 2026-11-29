package com.sonic.erp.facturacionmatching.controller;

import com.sonic.erp.facturacionmatching.dto.request.EnviarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.request.RespuestaFacturacionEventoRequest;
import com.sonic.erp.facturacionmatching.dto.response.EnvioFacturacionResponse;
import com.sonic.erp.facturacionmatching.dto.response.RespuestaFacturacionConsultaResponse;
import com.sonic.erp.facturacionmatching.service.FacturaEnvioService;
import com.sonic.erp.facturacionmatching.service.FacturaRespuestaService;
import com.sonic.erp.facturacionmatching.service.PubSubFacturacionConsumer;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/facturas")
@CrossOrigin(origins = "*")
@RequiredArgsConstructor
public class FacturaIntegracionController {

    private final FacturaEnvioService facturaEnvioService;
    private final FacturaRespuestaService facturaRespuestaService;
    private final PubSubFacturacionConsumer pubSubConsumer;

    //envio

    @PostMapping("/{idFactura}/enviar-facturacion")
    public ResponseEntity<EnvioFacturacionResponse> enviarAFacturacion(
            @PathVariable Long idFactura,
            @RequestBody(required = false) EnviarFacturaRequest request) {
        String usuario = (request != null) ? request.getUsuarioSolicitante() : null;
        return ResponseEntity.ok(facturaEnvioService.transferirFacturaAFacturacion(idFactura, usuario));
    }

    @GetMapping("/{idFactura}/envios-facturacion")
    public ResponseEntity<List<EnvioFacturacionResponse>> obtenerHistorialEnvios(@PathVariable Long idFactura) {
        return ResponseEntity.ok(facturaEnvioService.historialEnvios(idFactura));
    }

    //recepcion de respuesta

    @PostMapping("/simular-respuesta-facturacion")
    public ResponseEntity<RespuestaFacturacionConsultaResponse> simularRespuestaPubSub(
            @Valid @RequestBody RespuestaFacturacionEventoRequest evento) throws Exception {
        return ResponseEntity.ok(pubSubConsumer.simularRecepcionDesdeFacturacion(evento));
    }

    @GetMapping("/{idFactura}/respuesta-facturacion")
    public ResponseEntity<List<RespuestaFacturacionConsultaResponse>> consultarRespuestaPorFactura(
            @PathVariable Long idFactura) {
        return ResponseEntity.ok(facturaRespuestaService.consultarRespuestasPorFactura(idFactura));
    }
}