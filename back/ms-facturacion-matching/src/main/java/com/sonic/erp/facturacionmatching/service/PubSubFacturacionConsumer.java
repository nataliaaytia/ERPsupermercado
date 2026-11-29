package com.sonic.erp.facturacionmatching.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.sonic.erp.facturacionmatching.dto.request.RespuestaFacturacionEventoRequest;
import com.sonic.erp.facturacionmatching.dto.response.RespuestaFacturacionConsultaResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class PubSubFacturacionConsumer {

    private final FacturaRespuestaService respuestaService;
    private final ObjectMapper objectMapper;

    public RespuestaFacturacionConsultaResponse simularRecepcionDesdeFacturacion(
            RespuestaFacturacionEventoRequest evento) throws Exception {

        if (evento.getResponseEventId() == null || evento.getResponseEventId().isBlank()) {
            evento.setResponseEventId("RESP-FAC-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase());
        }
        if (evento.getFechaRespuestaExterna() == null) {
            evento.setFechaRespuestaExterna(LocalDateTime.now());
        }

        String jsonPayload = objectMapper.writeValueAsString(evento);

        System.out.println("==================================================");
        System.out.println("[SIMULADOR PUB/SUB LOCAL] Evento recibido de Facturación");
        System.out.println("ResponseEventId: " + evento.getResponseEventId() + " | CorrelationId: " + evento.getCorrelationId());
        System.out.println("Payload: " + jsonPayload);
        System.out.println("==================================================");

        return respuestaService.procesarRespuestaFacturacion(evento, jsonPayload);
    }
}