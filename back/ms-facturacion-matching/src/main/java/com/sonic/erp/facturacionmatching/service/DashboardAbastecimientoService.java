package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient.LineaOrden;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.Compromiso;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.FilaCompromiso;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.FilaSolicitud;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.Indicador;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.MovimientoRecepcion;
import com.sonic.erp.facturacionmatching.service.IndicadoresAbastecimientoService.SolicitudCerrada;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Supplier;
import java.util.stream.Collectors;

@Service
public class DashboardAbastecimientoService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");

    private final RestClient ordenes;
    private final RestClient recepcion;
    private final RestClient cotizaciones;
    private final ReferenciasFacturaClient referencias;
    private final IndicadoresAbastecimientoService calculadora;

    public DashboardAbastecimientoService(
            RestClient.Builder builder,
            ReferenciasFacturaClient referencias,
            IndicadoresAbastecimientoService calculadora,
            @Value("${servicios.ordenes.url:http://localhost:8083}") String urlOrdenes,
            @Value("${servicios.recepcion.url:http://localhost:8084}") String urlRecepcion,
            @Value("${servicios.cotizaciones.url:http://localhost:8082}") String urlCotizaciones
    ) {
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(3000);
        factory.setReadTimeout(5000);

        this.ordenes = builder.clone().requestFactory(factory).baseUrl(urlOrdenes).build();
        this.recepcion = builder.clone().requestFactory(factory).baseUrl(urlRecepcion).build();
        this.cotizaciones = builder.clone().requestFactory(factory).baseUrl(urlCotizaciones).build();
        this.referencias = referencias;
        this.calculadora = calculadora;
    }

    public Respuesta consultar(LocalDate desde, LocalDate hasta, LocalDate corte) {
        LocalDate hoy = LocalDate.now(ZONA);
        if (desde.isAfter(hasta) || hasta.isAfter(hoy) || corte.isAfter(hoy)) {
            throw new NegocioException(
                    "Revisa el período. La fecha final y el corte deben ser hasta hoy.",
                    HttpStatus.BAD_REQUEST);
        }

        var errores = new LinkedHashMap<String, String>();
        List<Compromiso> compromisos = List.of();
        List<MovimientoRecepcion> movimientos = List.of();
        List<SolicitudCerrada> solicitudes = List.of();
        List<Long> sinFechaCierre = List.of();

        try {
            compromisos = leer("Órdenes de Compra", () -> ordenes.get()
                    .uri("/api/compromisos-entrega/abastecimiento?corte={corte}", corte)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<Compromiso>>() {}));
            movimientos = consultarMovimientos(compromisos, desde, hasta, corte);
        } catch (NegocioException ex) {
            errores.put("KPI-01", ex.getMessage());
            errores.put("KPI-03", ex.getMessage());
        }

        try {
            var cierres = leer("Cotizaciones", () -> cotizaciones.get()
                    .uri("/api/solicitudes-cotizacion/abastecimiento/cierres"
                                    + "?desde={desde}&hasta={hasta}&corte={corte}",
                            desde, hasta, corte)
                    .retrieve()
                    .body(CierresCotizacion.class));

            solicitudes = cierres.solicitudes();
            sinFechaCierre = cierres.sinFechaCierre();

            if (!sinFechaCierre.isEmpty()) {
                errores.put("KPI-02",
                        "Hay solicitudes sin fecha de cierre que podrían pertenecer al período.");
            }
        } catch (NegocioException ex) {
            errores.put("KPI-02", ex.getMessage());
        }

        var calculado = calculadora.calcular(
                desde, hasta, corte, compromisos, movimientos, solicitudes);

        return new Respuesta(
                desde, hasta, corte, calculado.actualizadoEn(),
                errores.containsKey("KPI-01") ? null : calculado.entregas(),
                errores.containsKey("KPI-02") ? null : calculado.competencia(),
                errores.containsKey("KPI-03") ? null : calculado.vencidos(),
                Map.copyOf(errores), sinFechaCierre);
    }

    private List<MovimientoRecepcion> consultarMovimientos(
            List<Compromiso> compromisos, LocalDate desde, LocalDate hasta, LocalDate corte
    ) {
        var lineasPorOrden = compromisos.stream()
                .filter(compromiso -> !compromiso.anulado())
                .filter(compromiso -> !compromiso.fechaPactada().isBefore(desde))
                .filter(compromiso -> !compromiso.fechaPactada().isAfter(hasta))
                .filter(compromiso -> !compromiso.fechaPactada().isAfter(corte))
                .collect(Collectors.groupingBy(Compromiso::idOrden,
                        Collectors.mapping(Compromiso::idDetalleOrden, Collectors.toSet())));

        var resultado = new ArrayList<MovimientoRecepcion>();

        for (var entrada : lineasPorOrden.entrySet()) {
            Long idOrden = entrada.getKey();
            var movimientos = leer("Recepción para la orden " + idOrden, () -> recepcion.get()
                    .uri("/api/recepciones/abastecimiento/movimientos?idOrden={id}&corte={corte}",
                            idOrden, corte)
                    .retrieve()
                    .body(new ParameterizedTypeReference<List<MovimientoProducto>>() {}));

            if (movimientos.isEmpty()) {
                continue;
            }

            var orden = referencias.consultarOrden(idOrden);
            if (orden.detalles() == null) {
                throw falloFuente("Órdenes no devolvió las líneas de la orden " + idOrden + ".");
            }

            for (var movimiento : movimientos) {
                var candidatas = orden.detalles().stream()
                        .filter(linea -> Objects.equals(linea.productoId(), movimiento.productoId()))
                        .map(LineaOrden::idDetalle)
                        .toList();

                if (candidatas.isEmpty()) {
                    throw falloFuente("No se encontró la línea del producto "
                            + movimiento.productoId() + " en la orden " + idOrden + ".");
                }
                if (candidatas.stream().noneMatch(entrada.getValue()::contains)) {
                    continue;
                }
                if (candidatas.size() != 1) {
                    throw falloFuente("No se puede distinguir la línea del producto "
                            + movimiento.productoId() + " en la orden " + idOrden + ".");
                }

                resultado.add(new MovimientoRecepcion(
                        idOrden, candidatas.get(0), movimiento.fecha(), movimiento.cantidadNeta()));
            }
        }

        return resultado;
    }

    private <T> T leer(String fuente, Supplier<T> consulta) {
        try {
            T respuesta = consulta.get();
            if (respuesta == null) {
                throw falloFuente(fuente + " devolvió una respuesta vacía.");
            }
            return respuesta;
        } catch (RestClientResponseException ex) {
            String motivo = ex.getStatusCode().value() == 409
                    ? " informó que faltan datos para el corte."
                    : " respondió HTTP " + ex.getStatusCode().value() + ".";
            throw falloFuente(fuente + motivo);
        } catch (RestClientException ex) {
            throw falloFuente("No se pudo consultar " + fuente + ".");
        }
    }

    private NegocioException falloFuente(String mensaje) {
        return new NegocioException(mensaje, HttpStatus.BAD_GATEWAY);
    }

    public record MovimientoProducto(
            Long idOrden, Long productoId, LocalDate fecha, long cantidadNeta
    ) {
    }

    public record CierresCotizacion(
            List<SolicitudCerrada> solicitudes, List<Long> sinFechaCierre
    ) {
    }

    public record Respuesta(
            LocalDate desde,
            LocalDate hasta,
            LocalDate corte,
            OffsetDateTime actualizadoEn,
            Indicador<FilaCompromiso> entregas,
            Indicador<FilaSolicitud> competencia,
            Indicador<FilaCompromiso> vencidos,
            Map<String, String> errores,
            List<Long> solicitudesSinFechaCierre
    ) {
    }
}