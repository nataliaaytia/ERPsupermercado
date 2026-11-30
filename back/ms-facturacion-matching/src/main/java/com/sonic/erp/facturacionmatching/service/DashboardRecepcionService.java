package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.DashboardRecepcionResponse;
import com.sonic.erp.facturacionmatching.dto.response.InspeccionDashboardDTO;
import com.sonic.erp.facturacionmatching.dto.response.ProductosAceptadosDashboardDTO;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient.RecepcionDetalle;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient.RecepcionResumen;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
@RequiredArgsConstructor
public class DashboardRecepcionService {

    private final RecepcionesFacturaClient recepcionesClient;

    @Transactional(readOnly = true)
    public DashboardRecepcionResponse consultar(
            LocalDate desde,
            LocalDate hasta
    ) {

        if (desde != null && hasta != null && desde.isAfter(hasta)) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "La fecha desde no puede ser posterior a la fecha hasta."
            );
        }

        List<RecepcionResumen> resumenes =
                recepcionesClient.buscarPorPeriodo(desde, hasta);

        if (resumenes == null) {
            resumenes = List.of();
        }

        List<RecepcionResumen> autorizadas = resumenes.stream()
                .filter(r -> r.estado() != null
                        && "AUTORIZADA".equalsIgnoreCase(r.estado()))
                .toList();

        int totalRecepciones = autorizadas.size();
        int recepcionesConformes = 0;
        long totalProductosAceptados = 0;

        Map<Long, Long> aceptadosPorProducto = new HashMap<>();

        List<InspeccionDashboardDTO> detalle =
                new ArrayList<>();

        for (RecepcionResumen resumen : autorizadas) {

            RecepcionDetalle recepcion =
                    recepcionesClient.consultarDetalle(
                            resumen.idRecepcion()
                    );

            if (recepcion == null
                    || recepcion.detalles() == null
                    || !"AUTORIZADA".equalsIgnoreCase(
                    recepcion.estado()
            )) {
                continue;
            }

            boolean conforme = !recepcion.detalles().isEmpty();

            for (var linea : recepcion.detalles()) {

                int recibida = linea.cantidadRecibida() == null
                        ? 0
                        : linea.cantidadRecibida();

                int aceptada = linea.cantidadAceptada() == null
                        ? 0
                        : linea.cantidadAceptada();

                int rechazada = Math.max(0, recibida - aceptada);

                if (aceptada != recibida) {
                    conforme = false;
                }

                totalProductosAceptados += aceptada;

                aceptadosPorProducto.merge(
                        linea.productoId(),
                        (long) aceptada,
                        Long::sum
                );

                detalle.add(
                        new InspeccionDashboardDTO(
                                recepcion.idRecepcion(),
                                linea.idDetalle(),
                                linea.productoId(),
                                recepcion.fecha(),
                                recepcion.estado(),
                                recibida,
                                aceptada,
                                rechazada,
                                linea.observacion()
                        )
                );
            }

            if (conforme) {
                recepcionesConformes++;
            }
        }

        List<ProductosAceptadosDashboardDTO> productos =
                aceptadosPorProducto.entrySet()
                        .stream()
                        .sorted(Map.Entry.comparingByKey())
                        .map(entry ->
                                new ProductosAceptadosDashboardDTO(
                                        entry.getKey(),
                                        "NO DISPONIBLE",
                                        entry.getValue()
                                )
                        )
                        .toList();

        double porcentajeConformes =
                totalRecepciones == 0
                        ? 0.0
                        : Math.round(
                        (recepcionesConformes * 10000.0)
                        / totalRecepciones
                ) / 100.0;

        return new DashboardRecepcionResponse(
                desde,
                hasta,
                totalRecepciones,
                recepcionesConformes,
                porcentajeConformes,
                totalProductosAceptados,
                productos,
                detalle
        );
    }
}