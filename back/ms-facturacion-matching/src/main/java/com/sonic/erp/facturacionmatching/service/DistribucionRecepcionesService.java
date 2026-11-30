package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.DistribucionRecepcionDTO;
import com.sonic.erp.facturacionmatching.entity.AsignacionRecepcion;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient.RecepcionDetalle;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient.RecepcionResumen;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.repository.AsignacionRecepcionRepository;
import jakarta.persistence.EntityManager;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
public class DistribucionRecepcionesService {

    private final RecepcionesFacturaClient recepcionesClient;
    private final ReferenciasFacturaClient referencias;
    private final AsignacionRecepcionRepository asignaciones;
    private final EntityManager entityManager;

    public DistribucionRecepcionesService(
            RecepcionesFacturaClient recepcionesClient,
            ReferenciasFacturaClient referencias,
            AsignacionRecepcionRepository asignaciones,
            EntityManager entityManager
    ) {
        this.recepcionesClient = recepcionesClient;
        this.referencias = referencias;
        this.asignaciones = asignaciones;
        this.entityManager = entityManager;
    }

    @Transactional
    public List<DistribucionRecepcionDTO> distribuirFactura(
            FacturaProveedor factura,
            List<DetalleFactura> detallesFactura
    ) {
        if (factura == null || factura.getIdOrden() == null) {
            throw error(
                    HttpStatus.BAD_REQUEST,
                    "La factura no tiene una orden asociada."
            );
        }

        if (detallesFactura == null || detallesFactura.isEmpty()) {
            throw error(
                    HttpStatus.BAD_REQUEST,
                    "La factura no contiene detalles."
            );
        }

        /*
         * Bloqueo transaccional de las líneas de orden.
         * El orden ascendente de bloqueo ayuda a reducir deadlocks.
         */
        List<Long> idsDetalleOrden = detallesFactura.stream()
                .map(DetalleFactura::getIdDetalleOrden)
                .filter(Objects::nonNull)
                .distinct()
                .sorted()
                .toList();

        if (idsDetalleOrden.size() != detallesFactura.size()) {
            throw error(
                    HttpStatus.CONFLICT,
                    "La factura contiene líneas de orden repetidas o inválidas."
            );
        }

        for (Long idDetalleOrden : idsDetalleOrden) {
            bloquearDetalleOrden(idDetalleOrden);
        }

        /*
         * Liberación de reservas anteriores para permitir reevaluación.
         *
         * Los reintentos de una misma versión son controlados previamente
         * por RemisionMatchingService, que devuelve la remisión existente.
         *
         * Las reservas CONFIRMADAS no se liberan automáticamente.
         */
        List<AsignacionRecepcion> existentes =
                asignaciones.buscarAsignacionesActivasPorFactura(
                        factura.getIdFactura()
                );

        if (!existentes.isEmpty()) {

            boolean tieneConfirmadas = existentes.stream()
                    .anyMatch(a -> "CONFIRMADA".equalsIgnoreCase(a.getEstado()));

            if (tieneConfirmadas) {
                throw error(
                        HttpStatus.CONFLICT,
                        "La factura tiene asignaciones confirmadas. "
                                + "No se pueden liberar automáticamente."
                );
            }

            existentes.stream()
                    .filter(a -> "RESERVADA".equalsIgnoreCase(a.getEstado()))
                    .forEach(AsignacionRecepcion::liberar);

            /*
             * Fuerza que las reservas liberadas se reflejen antes
             * de recalcular la disponibilidad de las recepciones.
             */
            asignaciones.flush();
        }

        ReferenciasFacturaClient.Orden orden =
                referencias.consultarOrden(factura.getIdOrden());

        if (orden == null || orden.detalles() == null
                || orden.detalles().isEmpty()) {
            throw error(
                    HttpStatus.BAD_GATEWAY,
                    "No se pudo obtener el detalle de la orden de compra."
            );
        }

        Map<Long, Long> productoPorDetalleOrden =
                orden.detalles().stream().collect(
                        Collectors.toMap(
                                ReferenciasFacturaClient.LineaOrden::idDetalle,
                                ReferenciasFacturaClient.LineaOrden::productoId,
                                (a, b) -> {
                                    throw error(
                                            HttpStatus.CONFLICT,
                                            "La orden contiene identificadores de detalle duplicados."
                                    );
                                }
                        )
                );

        validarProductosFactura(
                detallesFactura,
                productoPorDetalleOrden
        );

        /*
         * El microservicio de recepciones devuelve las recepciones de la orden.
         */
        List<RecepcionResumen> resumenes =
                recepcionesClient.buscarPorOrden(factura.getIdOrden());

        List<RecepcionDetalle> recepcionesAutorizadas =
                cargarRecepcionesAutorizadas(
                        factura.getIdOrden(),
                        resumenes
                );

        if (recepcionesAutorizadas.isEmpty()) {
            throw error(
                    HttpStatus.CONFLICT,
                    "La orden no tiene recepciones autorizadas."
            );
        }

        /*
         * El servicio de recepciones no expone el ID de la línea de orden
         * dentro de cada detalle de recepción. Por eso no podemos distinguir
         * de forma inequívoca líneas repetidas del mismo producto.
         * Se rechaza ese escenario para no asignar cantidades incorrectamente.
         */
        validarProductosUnicosEnOrden(productoPorDetalleOrden);

        List<AsignacionRecepcion> nuevasAsignaciones =
                new ArrayList<>();

        List<DistribucionRecepcionDTO> resultados =
                new ArrayList<>();

        for (DetalleFactura detalleFactura : detallesFactura) {

            Long idDetalleOrden = detalleFactura.getIdDetalleOrden();
            Long productoId = detalleFactura.getIdProducto();

            BigDecimal solicitado = BigDecimal.valueOf(
                    detalleFactura.getCantidad()
            );

            BigDecimal restante = solicitado;

            List<DistribucionRecepcionDTO.AsignacionDTO> distribuidas =
                    new ArrayList<>();

            List<RecepcionDetalle> candidatas =
                    recepcionesAutorizadas.stream()
                            .filter(r -> r.detalles() != null)
                            .filter(r -> Objects.equals(
                                    r.idOrden(),
                                    factura.getIdOrden()
                            ))
                            .sorted(Comparator.comparing(
                                    RecepcionDetalle::idRecepcion
                            ))
                            .toList();

            for (RecepcionDetalle recepcion : candidatas) {

                for (var linea : recepcion.detalles()) {

                    if (!Objects.equals(
                            linea.productoId(),
                            productoId
                    )) {
                        continue;
                    }

                    if (linea.cantidadAceptada() == null
                            || linea.cantidadAceptada() <= 0) {
                        continue;
                    }

                    if (restante.compareTo(BigDecimal.ZERO) <= 0) {
                        break;
                    }

                    BigDecimal aceptada = BigDecimal.valueOf(
                            linea.cantidadAceptada()
                    );

                    BigDecimal yaAsignada =
                            asignaciones
                                    .sumarAsignacionesActivasPorDetalleRecepcion(
                                            linea.idDetalle()
                                    );

                    if (yaAsignada == null) {
                        yaAsignada = BigDecimal.ZERO;
                    }

                    BigDecimal disponible =
                            aceptada.subtract(yaAsignada);

                    if (disponible.compareTo(BigDecimal.ZERO) <= 0) {
                        continue;
                    }

                    BigDecimal cantidadAsignar =
                            disponible.min(restante);

                    AsignacionRecepcion nueva =
                            new AsignacionRecepcion(
                                    factura,
                                    detalleFactura.getIdDetalle(),
                                    idDetalleOrden,
                                    recepcion.idRecepcion(),
                                    linea.idDetalle(),
                                    cantidadAsignar
                            );

                    nuevasAsignaciones.add(nueva);

                    distribuidas.add(
                            new DistribucionRecepcionDTO.AsignacionDTO(
                                    recepcion.idRecepcion(),
                                    linea.idDetalle(),
                                    cantidadAsignar
                            )
                    );

                    restante = restante.subtract(cantidadAsignar);
                }

                if (restante.compareTo(BigDecimal.ZERO) <= 0) {
                    break;
                }
            }

            if (restante.compareTo(BigDecimal.ZERO) > 0) {
                throw error(
                        HttpStatus.CONFLICT,
                        "Cantidad insuficiente aceptada para el producto "
                                + productoId
                                + ", línea de orden "
                                + idDetalleOrden
                                + ". Cantidad solicitada: "
                                + solicitado
                                + "."
                );
            }

            resultados.add(
                    new DistribucionRecepcionDTO(
                            factura.getIdFactura(),
                            detalleFactura.getIdDetalle(),
                            idDetalleOrden,
                            productoId,
                            solicitado,
                            solicitado.subtract(restante),
                            distribuidas
                    )
            );
        }

        /*
         * Se guardan todas las asignaciones juntas.
         * Cualquier error posterior en la transacción de remisión
         * provoca rollback de estas asignaciones.
         */
        asignaciones.saveAll(nuevasAsignaciones);
        asignaciones.flush();

        return resultados;
    }

    private void bloquearDetalleOrden(Long idDetalleOrden) {

        entityManager.createNativeQuery(
                        "SELECT pg_advisory_xact_lock(CAST(:lockKey AS BIGINT))"
                )
                .setParameter("lockKey", idDetalleOrden)
                .getSingleResult();
    }

    private List<RecepcionDetalle> cargarRecepcionesAutorizadas(
            Long idOrden,
            List<RecepcionResumen> resumenes
    ) {
        if (resumenes == null || resumenes.isEmpty()) {
            return List.of();
        }

        List<RecepcionDetalle> resultado = new ArrayList<>();

        for (RecepcionResumen resumen : resumenes) {

            if (resumen.idOrden() == null
                    || !Objects.equals(resumen.idOrden(), idOrden)
                    || !"AUTORIZADA".equalsIgnoreCase(resumen.estado())) {
                continue;
            }

            RecepcionDetalle detalle =
                    recepcionesClient.consultarDetalle(
                            resumen.idRecepcion()
                    );

            if (detalle != null
                    && Objects.equals(detalle.idOrden(), idOrden)
                    && "AUTORIZADA".equalsIgnoreCase(detalle.estado())
                    && detalle.detalles() != null) {

                resultado.add(detalle);
            }
        }

        return resultado;
    }

    private void validarProductosFactura(
            List<DetalleFactura> detallesFactura,
            Map<Long, Long> productoPorDetalleOrden
    ) {
        for (DetalleFactura detalle : detallesFactura) {

            Long idDetalleOrden = detalle.getIdDetalleOrden();

            if (idDetalleOrden == null
                    || !productoPorDetalleOrden.containsKey(idDetalleOrden)) {
                throw error(
                        HttpStatus.CONFLICT,
                        "La línea de factura no corresponde a una línea de la orden."
                );
            }

            Long productoOrden =
                    productoPorDetalleOrden.get(idDetalleOrden);

            if (!Objects.equals(
                    productoOrden,
                    detalle.getIdProducto()
            )) {
                throw error(
                        HttpStatus.CONFLICT,
                        "El producto de la factura no coincide con el producto de la orden."
                );
            }
        }
    }

    private void validarProductosUnicosEnOrden(
            Map<Long, Long> productoPorDetalleOrden
    ) {
        long cantidadProductosDistintos =
                productoPorDetalleOrden.values()
                        .stream()
                        .distinct()
                        .count();

        if (cantidadProductosDistintos
                != productoPorDetalleOrden.size()) {
            throw error(
                    HttpStatus.CONFLICT,
                    "La orden contiene el mismo producto en varias líneas. "
                            + "El servicio de recepciones no expone el ID de la "
                            + "línea de orden en sus detalles, por lo que no se "
                            + "puede distribuir de forma segura."
            );
        }
    }

    private List<DistribucionRecepcionDTO> construirResultadosExistentes(
            FacturaProveedor factura,
            List<DetalleFactura> detallesFactura,
            List<AsignacionRecepcion> existentes
    ) {
        Map<Long, List<AsignacionRecepcion>> porDetalleFactura =
                existentes.stream().collect(
                        Collectors.groupingBy(
                                AsignacionRecepcion::getIdDetalleFactura
                        )
                );

        return detallesFactura.stream()
                .map(detalle -> {

                    List<AsignacionRecepcion> filas =
                            porDetalleFactura.getOrDefault(
                                    detalle.getIdDetalle(),
                                    List.of()
                            );

                    List<DistribucionRecepcionDTO.AsignacionDTO>
                            asignadas = filas.stream()
                            .map(a ->
                                    new DistribucionRecepcionDTO.AsignacionDTO(
                                            a.getIdRecepcion(),
                                            a.getIdDetalleRecepcion(),
                                            a.getCantidadAsignada()
                                    )
                            )
                            .toList();

                    BigDecimal cantidadAsignada =
                            filas.stream()
                                    .map(AsignacionRecepcion::getCantidadAsignada)
                                    .reduce(
                                            BigDecimal.ZERO,
                                            BigDecimal::add
                                    );

                    return new DistribucionRecepcionDTO(
                            factura.getIdFactura(),
                            detalle.getIdDetalle(),
                            detalle.getIdDetalleOrden(),
                            detalle.getIdProducto(),
                            BigDecimal.valueOf(detalle.getCantidad()),
                            cantidadAsignada,
                            asignadas
                    );
                })
                .toList();
    }

    private ResponseStatusException error(
            HttpStatus status,
            String mensaje
    ) {
        return new ResponseStatusException(status, mensaje);
    }
}