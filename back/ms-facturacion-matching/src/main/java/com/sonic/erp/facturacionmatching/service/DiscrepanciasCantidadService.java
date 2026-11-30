package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.DiscrepanciaCantidadDTO;
import com.sonic.erp.facturacionmatching.dto.response.DiscrepanciasCantidadResponse;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.RecepcionesFacturaClient;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class DiscrepanciasCantidadService {

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final ReferenciasFacturaClient referencias;
    private final RecepcionesFacturaClient recepcionesClient;

    @Transactional(readOnly = true)
    public DiscrepanciasCantidadResponse analizar(Long idFactura) {

        var factura = facturas.findById(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura.",
                        HttpStatus.NOT_FOUND
                ));

        if (factura.getIdOrden() == null) {
            throw new NegocioException(
                    "La factura no tiene una orden asociada.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        var orden = referencias.consultarOrden(factura.getIdOrden());

        if (orden == null || orden.detalles() == null) {
            throw new NegocioException(
                    "No se pudo consultar el detalle de la orden.",
                    HttpStatus.BAD_GATEWAY
            );
        }

        var lineasFactura = detalles.findByFacturaIdFactura(idFactura);

        if (lineasFactura.isEmpty()) {
            throw new NegocioException(
                    "La factura no contiene líneas.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        /*
         * Mapa de líneas de orden por identificador.
         */
        Map<Long, ReferenciasFacturaClient.LineaOrden> lineasOrden =
                new HashMap<>();

        /*
         * Mapa de productos de la orden.
         */
        Map<Long, Long> productoPorDetalleOrden = new HashMap<>();

        /*
         * Detectamos productos repetidos en la orden.
         * El servicio de recepciones expone productoId, pero no
         * idDetalleOrden, por lo que no podemos separar recepciones
         * de dos líneas de orden que correspondan al mismo producto.
         */
        Set<Long> productosDuplicados = new HashSet<>();

        Map<Long, Long> primeraLineaPorProducto = new HashMap<>();

        for (var lineaOrden : orden.detalles()) {

            lineasOrden.put(
                    lineaOrden.idDetalle(),
                    lineaOrden
            );

            productoPorDetalleOrden.put(
                    lineaOrden.idDetalle(),
                    lineaOrden.productoId()
            );

            Long anterior = primeraLineaPorProducto.putIfAbsent(
                    lineaOrden.productoId(),
                    lineaOrden.idDetalle()
            );

            if (anterior != null) {
                productosDuplicados.add(lineaOrden.productoId());
            }
        }

        /*
         * Se identifican productos duplicados para evitar
         * atribuir cantidades de recepción incorrectamente.
         */
        if (!productosDuplicados.isEmpty()) {
            throw new NegocioException(
                    "La orden contiene productos repetidos. "
                            + "El servicio de recepciones no permite "
                            + "distinguir sus líneas de orden por separado. "
                            + "Productos afectados: "
                            + productosDuplicados,
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        /*
         * Consultar recepciones de la orden.
         */
        var resumenes = recepcionesClient.buscarPorOrden(
                factura.getIdOrden()
        );

        /*
         * Acumuladores de cantidades por producto.
         */
        Map<Long, BigDecimal> recibidasPorProducto = new HashMap<>();
        Map<Long, BigDecimal> aceptadasPorProducto = new HashMap<>();
        Map<Long, BigDecimal> rechazadasPorProducto = new HashMap<>();

        /*
         * Solo se contabilizan recepciones autorizadas.
         */
        for (var resumen : resumenes) {

            if (resumen.idOrden() == null
                    || !Objects.equals(
                    resumen.idOrden(),
                    factura.getIdOrden()
            )
                    || !"AUTORIZADA".equalsIgnoreCase(
                    resumen.estado()
            )) {
                continue;
            }

            var recepcion = recepcionesClient.consultarDetalle(
                    resumen.idRecepcion()
            );

            if (recepcion == null
                    || !Objects.equals(
                    recepcion.idOrden(),
                    factura.getIdOrden()
            )
                    || !"AUTORIZADA".equalsIgnoreCase(
                    recepcion.estado()
            )
                    || recepcion.detalles() == null) {
                continue;
            }

            for (var lineaRecepcion : recepcion.detalles()) {

                if (lineaRecepcion.productoId() == null) {
                    continue;
                }

                BigDecimal recibida = BigDecimal.valueOf(
                        lineaRecepcion.cantidadRecibida() == null
                                ? 0
                                : lineaRecepcion.cantidadRecibida()
                );

                BigDecimal aceptada = BigDecimal.valueOf(
                        lineaRecepcion.cantidadAceptada() == null
                                ? 0
                                : lineaRecepcion.cantidadAceptada()
                );

                /*
                 * Evitamos cantidades negativas o inconsistentes.
                 */
                if (recibida.compareTo(BigDecimal.ZERO) < 0
                        || aceptada.compareTo(BigDecimal.ZERO) < 0
                        || aceptada.compareTo(recibida) > 0) {
                    throw new NegocioException(
                            "La recepción "
                                    + recepcion.idRecepcion()
                                    + " contiene cantidades inconsistentes "
                                    + "para el producto "
                                    + lineaRecepcion.productoId(),
                            HttpStatus.UNPROCESSABLE_ENTITY
                    );
                }

                BigDecimal rechazada = recibida.subtract(aceptada);

                Long productoId = lineaRecepcion.productoId();

                recibidasPorProducto.merge(
                        productoId,
                        recibida,
                        BigDecimal::add
                );

                aceptadasPorProducto.merge(
                        productoId,
                        aceptada,
                        BigDecimal::add
                );

                rechazadasPorProducto.merge(
                        productoId,
                        rechazada,
                        BigDecimal::add
                );
            }
        }

        var resultados = new ArrayList<DiscrepanciaCantidadDTO>();

        int lineasConDiferencias = 0;
        int lineasConProductoAjeno = 0;

        /*
         * Evaluar cada línea de factura.
         */
        for (DetalleFactura lineaFactura : lineasFactura) {

            Long idDetalleOrden = lineaFactura.getIdDetalleOrden();
            Long productoFactura = lineaFactura.getIdProducto();

            var lineaOrden = lineasOrden.get(idDetalleOrden);

            boolean productoAjeno =
                    lineaOrden == null
                            || !Objects.equals(
                            lineaOrden.productoId(),
                            productoFactura
                    );

            BigDecimal cantidadFacturada = BigDecimal.valueOf(
                    lineaFactura.getCantidad() == null
                            ? 0
                            : lineaFactura.getCantidad()
            );

            BigDecimal cantidadRecibida = BigDecimal.ZERO;
            BigDecimal cantidadAceptada = BigDecimal.ZERO;
            BigDecimal cantidadRechazada = BigDecimal.ZERO;

            /*
             * Si el producto pertenece a la orden,
             * obtenemos las cantidades acumuladas de recepción.
             */
            if (!productoAjeno) {

                cantidadRecibida = recibidasPorProducto.getOrDefault(
                        productoFactura,
                        BigDecimal.ZERO
                );

                cantidadAceptada = aceptadasPorProducto.getOrDefault(
                        productoFactura,
                        BigDecimal.ZERO
                );

                cantidadRechazada = rechazadasPorProducto.getOrDefault(
                        productoFactura,
                        BigDecimal.ZERO
                );
            }

            /*
             * Cantidad facturada que excede la aceptada.
             */
            BigDecimal excedenteFacturado = productoAjeno
                    ? cantidadFacturada
                    : cantidadFacturada.subtract(cantidadAceptada)
                    .max(BigDecimal.ZERO);

            boolean tieneDiferencia =
                    productoAjeno
                            || cantidadFacturada.compareTo(
                            cantidadAceptada
                    ) > 0;

            String resultado;

            if (productoAjeno) {
                resultado = "PRODUCTO AJENO";
                lineasConProductoAjeno++;
            } else if (tieneDiferencia) {
                resultado = "DIFERENCIA DE CANTIDAD";
            } else {
                resultado = "CONFORME";
            }

            if (tieneDiferencia) {
                lineasConDiferencias++;
            }

            resultados.add(
                    new DiscrepanciaCantidadDTO(
                            idFactura,
                            factura.getIdOrden(),
                            idDetalleOrden,
                            productoFactura,
                            cantidadFacturada,
                            cantidadRecibida,
                            cantidadAceptada,
                            cantidadRechazada,
                            excedenteFacturado,
                            productoAjeno,
                            tieneDiferencia,
                            resultado
                    )
            );
        }

        return new DiscrepanciasCantidadResponse(
                idFactura,
                factura.getIdOrden(),
                resultados.size(),
                lineasConDiferencias,
                lineasConProductoAjeno,
                lineasConDiferencias == 0,
                resultados
        );
    }
}