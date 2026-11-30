package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.ComparacionPreciosResponse;
import com.sonic.erp.facturacionmatching.dto.response.DiferenciaPrecioDTO;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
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
import java.util.Map;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class ComparacionPreciosService {

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final ReferenciasFacturaClient referencias;

    @Transactional(readOnly = true)
    public ComparacionPreciosResponse comparar(Long idFactura) {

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

        if (orden.detalles() == null) {
            throw new NegocioException(
                    "La orden no contiene detalles.",
                    HttpStatus.BAD_GATEWAY
            );
        }

        Map<Long, ReferenciasFacturaClient.LineaOrden> lineasOrden =
                new HashMap<>();

        for (var linea : orden.detalles()) {
            lineasOrden.put(linea.idDetalle(), linea);
        }

        var lineasFactura = detalles.findByFacturaIdFactura(idFactura);

        if (lineasFactura.isEmpty()) {
            throw new NegocioException(
                    "La factura no contiene líneas.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        var resultados = new ArrayList<DiferenciaPrecioDTO>();

        int lineasConDiferencias = 0;

        for (DetalleFactura lineaFactura : lineasFactura) {

            Long idDetalleOrden = lineaFactura.getIdDetalleOrden();

            var lineaOrden = lineasOrden.get(idDetalleOrden);

            if (lineaOrden == null) {
                throw new NegocioException(
                        "No se encontró la línea "
                                + idDetalleOrden
                                + " en la orden de compra.",
                        HttpStatus.UNPROCESSABLE_ENTITY
                );
            }

            if (!Objects.equals(
                    lineaFactura.getIdProducto(),
                    lineaOrden.productoId()
            )) {
                throw new NegocioException(
                        "El producto de la línea "
                                + idDetalleOrden
                                + " no coincide con la orden.",
                        HttpStatus.UNPROCESSABLE_ENTITY
                );
            }

            BigDecimal precioFacturado =
                    lineaFactura.getPrecio() == null
                            ? BigDecimal.ZERO
                            : lineaFactura.getPrecio();

            BigDecimal precioAcordado =
                    lineaOrden.precio() == null
                            ? BigDecimal.ZERO
                            : lineaOrden.precio();

            BigDecimal diferenciaPrecio =
                    precioFacturado.subtract(precioAcordado);

            BigDecimal descuentoFacturado =
                    lineaFactura.getDescuento() == null
                            ? BigDecimal.ZERO
                            : lineaFactura.getDescuento();

            /*
             * La orden de compra actual no contiene campo descuento.
             * Por lo tanto, el descuento acordado se considera cero.
             */
            BigDecimal descuentoAcordado = BigDecimal.ZERO;

            BigDecimal diferenciaDescuento =
                    descuentoFacturado.subtract(descuentoAcordado);

            boolean diferenciaPrecioDetectada =
                    diferenciaPrecio.compareTo(BigDecimal.ZERO) != 0;

            boolean diferenciaDescuentoDetectada =
                    diferenciaDescuento.compareTo(BigDecimal.ZERO) != 0;

            boolean tieneDiferencia =
                    diferenciaPrecioDetectada
                            || diferenciaDescuentoDetectada;

            String resultado = tieneDiferencia
                    ? "CON DIFERENCIA"
                    : "CONFORME";

            if (tieneDiferencia) {
                lineasConDiferencias++;
            }

            resultados.add(new DiferenciaPrecioDTO(
                    idFactura,
                    factura.getIdOrden(),
                    idDetalleOrden,
                    lineaFactura.getIdProducto(),
                    precioFacturado,
                    precioAcordado,
                    diferenciaPrecio,
                    descuentoFacturado,
                    descuentoAcordado,
                    diferenciaDescuento,
                    tieneDiferencia,
                    resultado
            ));
        }

        return new ComparacionPreciosResponse(
                idFactura,
                factura.getIdOrden(),
                resultados.size(),
                lineasConDiferencias,
                lineasConDiferencias == 0,
                resultados
        );
    }
}