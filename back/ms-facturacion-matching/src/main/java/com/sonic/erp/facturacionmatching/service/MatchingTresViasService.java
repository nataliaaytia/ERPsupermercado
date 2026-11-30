
package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.MatchingTresViasResponse;
import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class MatchingTresViasService {

    private final FacturaProveedorRepository facturas;
    private final ValidacionMatchingRepository validaciones;
    private final DiscrepanciasCantidadService discrepanciasService;
    private final ReferenciasFacturaClient referencias;

    @Transactional
    public MatchingTresViasResponse ejecutar(Long idFactura) {

        var factura = facturas.findByIdForUpdate(idFactura)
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

        Integer version = factura.getVersion();

        if (version == null) {
            throw new NegocioException(
                    "La factura no tiene una versión definida.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        // Consultar orden de compra
        var orden = referencias.consultarOrden(factura.getIdOrden());

        if (orden.detalles() == null || orden.detalles().isEmpty()) {
            throw new NegocioException(
                    "La orden no contiene líneas.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        // Verificar que la orden corresponda al proveedor
        if (orden.proveedorId() != null
                && !orden.proveedorId().equals(factura.getIdProveedor())) {

            throw new NegocioException(
                    "El proveedor de la factura no coincide con el proveedor de la orden.",
                    HttpStatus.CONFLICT
            );
        }

        // Calcular total de orden
        BigDecimal totalOrden = orden.detalles().stream()
                .map(linea -> {
                    if (linea.subtotal() != null) {
                        return linea.subtotal();
                    }

                    if (linea.precio() != null && linea.cantidad() != null) {
                        return linea.precio().multiply(
                                BigDecimal.valueOf(linea.cantidad())
                        );
                    }

                    return BigDecimal.ZERO;
                })
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalFacturado = factura.getMontoTotal();

        if (totalFacturado == null) {
            throw new NegocioException(
                    "La factura no tiene un monto total definido.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        // Ejecutar análisis de cantidades y recepciones
        var analisis = discrepanciasService.analizar(idFactura);

        // Comparar total de orden y total facturado
        boolean diferenciaTotal = totalOrden.compareTo(totalFacturado) != 0;

        boolean conformeCantidades = analisis.conforme();

        boolean conforme = conformeCantidades && !diferenciaTotal;

        String resultado = conforme ? "CONFORME" : "OBSERVADO";

        StringBuilder observacion = new StringBuilder();

        if (!conformeCantidades) {
            observacion.append(
                    "Se encontraron diferencias en las cantidades "
                            + "facturadas y recibidas."
            );
        }

        if (diferenciaTotal) {
            if (!observacion.isEmpty()) {
                observacion.append(" ");
            }

            observacion.append(
                            "El total de la factura (")
                    .append(totalFacturado)
                    .append(") no coincide con el total de la orden (")
                    .append(totalOrden)
                    .append(").");
        }

        if (conforme) {
            observacion.append(
                    " Matching de tres vías conforme: "
                            + "orden, recepción y factura conciliadas."
            );
        }

        // Calcular intento de evaluación
        long intentoAnterior = validaciones
                .countByFacturaIdFacturaAndVersionFactura(
                        idFactura,
                        version
                );

        int intento = Math.toIntExact(intentoAnterior + 1);

        // Persistir evaluación
        ValidacionMatching validacion = new ValidacionMatching();

        validacion.setFactura(factura);
        validacion.setIdOrden(factura.getIdOrden());
        validacion.setFechaValidacion(LocalDateTime.now());
        validacion.setVersionFactura(version);
        validacion.setIntento(intento);
        validacion.setTotalOrden(totalOrden);
        validacion.setTotalFacturado(totalFacturado);
        validacion.setResultado(resultado);
        validacion.setObservacion(observacion.toString());
        validacion.setResponsable("EJECUCION_MATCHING");

        ValidacionMatching guardada = validaciones.save(validacion);

        return new MatchingTresViasResponse(
                guardada.getIdValidacion(),
                factura.getIdFactura(),
                factura.getIdOrden(),
                version,
                intento,
                guardada.getFechaValidacion(),
                totalOrden,
                totalFacturado,
                resultado,
                observacion.toString(),
                guardada.getResponsable()
        );
    }
}
