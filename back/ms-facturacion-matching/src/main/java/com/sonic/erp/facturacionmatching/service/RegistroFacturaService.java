package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.RegistrarFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient.LineaOrden;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.sonic.erp.facturacionmatching.exception.FacturaDuplicadaException;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RegistroFacturaService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    private static final BigDecimal MAXIMO_MONTO = new BigDecimal("9999999999999999.99");
    private static final String INDICE_NUMERO_FACTURA =
            "ux_factura_proveedor_numero_normalizado";

    private final ReferenciasFacturaClient referencias;
    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;

    @Transactional
    public RegistrarFacturaResponse registrar(RegistrarFacturaRequest datos) {
        if (datos.fechaEmision().isAfter(LocalDate.now(ZONA))) {
            throw invalida("La fecha de emisión no puede ser futura.");
        }

        var orden = referencias.consultarOrden(datos.idOrden());

        if (!"ACEPTADA_PROVEEDOR".equalsIgnoreCase(orden.estado())) {
            throw invalida("La orden de compra debe estar confirmada.");
        }
        if (!datos.idProveedor().equals(orden.proveedorId())) {
            throw invalida("El proveedor seleccionado no corresponde a la orden.");
        }
        if (orden.detalles() == null) {
            throw new NegocioException("La orden no devolvió sus líneas.", HttpStatus.BAD_GATEWAY);
        }

        var lineasOrden = orden.detalles().stream()
                .collect(Collectors.toMap(LineaOrden::idDetalle, Function.identity()));
        var lineasUsadas = new HashSet<Long>();
        var lineasFactura = new ArrayList<DetalleFactura>();
        BigDecimal total = BigDecimal.ZERO;

        var factura = new FacturaProveedor();
        factura.setIdOrden(datos.idOrden());
        factura.setIdProveedor(orden.proveedorId());
        factura.setNumero(datos.numeroFactura());
        factura.setFechaEmision(datos.fechaEmision());
        factura.setFechaRegistro(LocalDateTime.now(ZONA));
        factura.setCondicionPago(datos.condicionPago().trim());
        factura.setMoneda(datos.moneda() == null ? "BOB" : datos.moneda());
        factura.setMontoDeclarado(datos.totalDeclarado());
        factura.setEstado("BORRADOR");
        factura.setVersion(1);

        for (var linea : datos.detalles()) {
            var lineaOrden = lineasOrden.get(linea.idDetalleOrden());
            if (lineaOrden == null) {
                throw invalida("La línea " + linea.idDetalleOrden() + " no pertenece a la orden.");
            }
            if (!lineasUsadas.add(linea.idDetalleOrden())) {
                throw invalida("La línea " + linea.idDetalleOrden() + " aparece más de una vez.");
            }

            BigDecimal descuento = linea.descuento() == null ? BigDecimal.ZERO : linea.descuento();
            BigDecimal impuesto = linea.impuestoAdicional() == null
                    ? BigDecimal.ZERO : linea.impuestoAdicional();
            BigDecimal bruto = linea.precioUnitario().multiply(BigDecimal.valueOf(linea.cantidad()));
            if (descuento.compareTo(bruto) > 0) {
                throw invalida("El descuento de la línea " + linea.idDetalleOrden() + " supera su importe.");
            }

            BigDecimal subtotal = bruto.subtract(descuento);
            total = total.add(subtotal).add(impuesto);
            if (total.compareTo(MAXIMO_MONTO) > 0) {
                throw invalida("El total supera el importe máximo admitido.");
            }

            var detalle = new DetalleFactura();
            detalle.setFactura(factura);
            detalle.setIdDetalleOrden(lineaOrden.idDetalle());
            detalle.setIdProducto(lineaOrden.productoId());
            detalle.setCantidad(linea.cantidad());
            detalle.setPrecio(linea.precioUnitario());
            detalle.setDescuento(descuento);
            detalle.setImpuestoAdicional(impuesto);
            detalle.setSubtotal(subtotal);
            lineasFactura.add(detalle);
        }

        var proveedor = referencias.consultarProveedor(orden.proveedorId());
        factura.setNitProveedor(proveedor.nitRuc());
        factura.setRazonSocialProveedor(proveedor.razonSocial());
        factura.setMontoTotal(total);

        try {
            facturas.saveAndFlush(factura);
        } catch (DataIntegrityViolationException ex) {
            for (Throwable causa = ex; causa != null; causa = causa.getCause()) {
                if (causa instanceof ConstraintViolationException violacion
                        && "23505".equals(violacion.getSQLState())) {
                    throw new FacturaDuplicadaException(
                            factura.getIdProveedor(), factura.getNumero(), ex);
                }
            }
            throw ex;
        }

        detalles.saveAll(lineasFactura);

        return new RegistrarFacturaResponse(
                factura.getIdFactura(), factura.getIdOrden(), factura.getIdProveedor(),
                factura.getNumero(), factura.getFechaEmision(), factura.getFechaRegistro(),
                factura.getCondicionPago(), factura.getMoneda(), factura.getMontoTotal(),
                factura.getMontoDeclarado(), factura.getEstado(), factura.getVersion()
        );
    }

    private NegocioException invalida(String mensaje) {
        return new NegocioException(mensaje, HttpStatus.UNPROCESSABLE_ENTITY);
    }
}