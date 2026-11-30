
package com.sonic.erp.facturacionmatching.integration;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.math.BigDecimal;
import java.util.List;

@Component
public class ReferenciasFacturaClient {

    private final RestClient ordenes;
    private final RestClient proveedores;

    public ReferenciasFacturaClient(
            RestClient.Builder builder,
            @Value("${servicios.ordenes.url:http://localhost:8083}") String urlOrdenes,
            @Value("${servicios.proveedores.url:http://localhost:8080}") String urlProveedores
    ) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);

        ordenes = builder.clone()
                .requestFactory(factory)
                .baseUrl(urlOrdenes)
                .build();

        proveedores = builder.clone()
                .requestFactory(factory)
                .baseUrl(urlProveedores)
                .build();
    }

    public Orden consultarOrden(Long idOrden) {
        return consultar(
                ordenes,
                "/api/ordenes-compra/{id}",
                idOrden,
                Orden.class,
                "orden"
        );
    }

    public Proveedor consultarProveedor(Long idProveedor) {
        return consultar(
                proveedores,
                "/proveedores/{id}",
                idProveedor,
                Proveedor.class,
                "proveedor"
        );
    }

    private <T> T consultar(
            RestClient cliente,
            String ruta,
            Long id,
            Class<T> tipo,
            String recurso
    ) {
        try {
            T respuesta = cliente.get()
                    .uri(ruta, id)
                    .retrieve()
                    .body(tipo);

            if (respuesta == null) {
                throw new NegocioException(
                        "Respuesta vacía al consultar " + recurso + ".",
                        HttpStatus.BAD_GATEWAY
                );
            }

            return respuesta;

        } catch (RestClientResponseException ex) {
            if (ex.getStatusCode().value() == 404) {
                throw new NegocioException(
                        "No se encontró " + recurso + ".",
                        HttpStatus.NOT_FOUND
                );
            }

            throw new NegocioException(
                    "No se pudo consultar " + recurso + ".",
                    HttpStatus.BAD_GATEWAY
            );

        } catch (RestClientException ex) {
            throw new NegocioException(
                    "No se pudo consultar " + recurso + ".",
                    HttpStatus.BAD_GATEWAY
            );
        }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Orden(
            Long proveedorId,
            String estado,
            List<LineaOrden> detalles,
            String numero
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record LineaOrden(
            Long idDetalle,
            Long productoId,
            Integer cantidad,
            BigDecimal precio,
            BigDecimal subtotal
    ) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Proveedor(
            String nitRuc,
            String razonSocial
    ) {
    }
}
