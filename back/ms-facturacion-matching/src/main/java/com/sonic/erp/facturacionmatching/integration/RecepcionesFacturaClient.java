package com.sonic.erp.facturacionmatching.integration;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.List;

@Component
public class RecepcionesFacturaClient {

    private final RestClient restClient;

    public RecepcionesFacturaClient(
            @Value("${servicios.recepciones.url:http://localhost:8084}")
            String baseUrl
    ) {
        this.restClient = RestClient.builder()
                .baseUrl(baseUrl)
                .build();
    }

    /*
     * Consulta recepciones por orden.
     * Se conserva para HU1 y otras funcionalidades existentes.
     */
    public List<RecepcionResumen> buscarPorOrden(Long idOrden) {
        try {
            List<RecepcionResumen> resultado = restClient.get()
                    .uri("/api/recepciones/buscar?idOrden={idOrden}", idOrden)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<RecepcionResumen>>() {});

            return resultado == null ? List.of() : resultado;

        } catch (RestClientException e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudieron consultar las recepciones de la orden " + idOrden,
                    e
            );
        }
    }

    /*
     * Nueva consulta por período para el dashboard.
     */
    public List<RecepcionResumen> buscarPorPeriodo(
            LocalDate desde,
            LocalDate hasta
    ) {
        try {
            List<RecepcionResumen> resultado = restClient.get()
                    .uri(uriBuilder -> uriBuilder
                            .path("/api/recepciones/buscar")
                            .queryParamIfPresent(
                                    "desde",
                                    java.util.Optional.ofNullable(desde)
                            )
                            .queryParamIfPresent(
                                    "hasta",
                                    java.util.Optional.ofNullable(hasta)
                            )
                            .build()
                    )
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<RecepcionResumen>>() {});

            return resultado == null ? List.of() : resultado;

        } catch (RestClientException e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudieron consultar las recepciones del período",
                    e
            );
        }
    }

    /*
     * Consulta el detalle de una recepción.
     * Se conserva para HU1.
     */
    public RecepcionDetalle consultarDetalle(Long idRecepcion) {
        try {
            RecepcionDetalle detalle = restClient.get()
                    .uri("/api/recepciones/{idRecepcion}/detalle", idRecepcion)
                    .retrieve()
                    .body(RecepcionDetalle.class);

            if (detalle == null) {
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY,
                        "El servicio de recepciones devolvió una respuesta vacía."
                );
            }

            return detalle;

        } catch (RestClientException e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudo consultar la recepción " + idRecepcion,
                    e
            );
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RecepcionResumen(
            Long idRecepcion,
            Long idOrden,
            String numeroOrden,
            Long proveedorId,
            LocalDate fecha,
            String documento,
            String almacen,
            String estado
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RecepcionDetalle(
            Long idRecepcion,
            Long idOrden,
            String numeroOrden,
            Long proveedorId,
            LocalDate fecha,
            String documento,
            String almacen,
            String estado,
            String observacion,
            List<LineaRecepcion> detalles
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record LineaRecepcion(
            Long idDetalle,
            Long productoId,
            Integer cantidadRecibida,
            Integer cantidadAceptada,
            String observacion
    ) {
    }
}