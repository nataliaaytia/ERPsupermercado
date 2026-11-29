package com.sonic.erp.facturacionmatching.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.sonic.erp.facturacionmatching.dto.request.EditarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ValidarImportesFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.RegistrarFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.FacturaVersion;
import com.sonic.erp.facturacionmatching.exception.FacturaDuplicadaException;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient.LineaOrden;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaVersionRepository;
import lombok.RequiredArgsConstructor;
import org.hibernate.exception.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class EdicionFacturaService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final FacturaVersionRepository versiones;
    private final ReferenciasFacturaClient referencias;
    private final ImportesFacturaService importes;
    private final ObjectMapper json;

    @Transactional
    public JsonNode editar(Long idFactura, EditarFacturaRequest datos) {
        var factura = facturas.findByIdForUpdate(idFactura)
                .orElseThrow(() -> noEncontrada("No se encontró la factura."));

        int versionActual = factura.getVersion() == null ? 1 : factura.getVersion();
        if (versionActual != datos.versionEsperada()) {
            throw new NegocioException(
                    "La versión de la factura cambió. Vuelve a abrirla antes de editar.",
                    HttpStatus.CONFLICT);
        }
        if (!"BORRADOR".equalsIgnoreCase(factura.getEstado())) {
            throw new NegocioException(
                    "La factura no está disponible para edición.",
                    HttpStatus.CONFLICT);
        }
        if (datos.fechaEmision().isAfter(LocalDate.now(ZONA))) {
            throw invalida("La fecha de emisión no puede ser futura.");
        }

        var calculo = importes.validar(new ValidarImportesFacturaRequest(
                "BOB", datos.totalDeclarado(), datos.detalles()));
        if (!calculo.conforme()) {
            throw invalida(String.join(" ", calculo.errores()));
        }

        var orden = referencias.consultarOrden(factura.getIdOrden());
        if (!factura.getIdProveedor().equals(orden.proveedorId())) {
            throw invalida("El proveedor de la orden ya no coincide con el de la factura.");
        }
        if (orden.detalles() == null) {
            throw new NegocioException("La orden no devolvió sus líneas.", HttpStatus.BAD_GATEWAY);
        }

        var lineasOrden = orden.detalles().stream()
                .collect(Collectors.toMap(LineaOrden::idDetalle, Function.identity()));
        var usadas = new HashSet<Long>();
        var nuevasLineas = new ArrayList<DetalleFactura>();

        for (int i = 0; i < datos.detalles().size(); i++) {
            var entrada = datos.detalles().get(i);
            var lineaOrden = lineasOrden.get(entrada.idDetalleOrden());

            if (lineaOrden == null) {
                throw invalida("La línea " + entrada.idDetalleOrden() + " no pertenece a la orden.");
            }
            if (!usadas.add(entrada.idDetalleOrden())) {
                throw invalida("La línea " + entrada.idDetalleOrden() + " está repetida.");
            }

            var calculada = calculo.detalles().get(i);
            var detalle = new DetalleFactura();
            detalle.setFactura(factura);
            detalle.setIdDetalleOrden(lineaOrden.idDetalle());
            detalle.setIdProducto(lineaOrden.productoId());
            detalle.setCantidad(entrada.cantidad());
            detalle.setPrecio(entrada.precioUnitario());
            detalle.setDescuento(calculada.descuento());
            detalle.setImpuestoAdicional(calculada.impuesto());
            detalle.setSubtotal(calculada.subtotal());
            nuevasLineas.add(detalle);
        }

        var anteriores = detalles.findByFacturaIdFactura(idFactura);
        versiones.save(new FacturaVersion(
                factura, versionActual, capturar(factura, versionActual, anteriores).toString(),
                LocalDateTime.now(ZONA)));

        factura.setNumero(datos.numeroFactura());
        factura.setFechaEmision(datos.fechaEmision());
        factura.setCondicionPago(datos.condicionPago().trim());
        factura.setMoneda(calculo.moneda());
        factura.setMontoDeclarado(calculo.totalDeclarado());
        factura.setMontoTotal(calculo.total());
        factura.setVersion(versionActual + 1);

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

        detalles.deleteAll(anteriores);
        detalles.saveAll(nuevasLineas);

        return capturar(factura, factura.getVersion(), nuevasLineas);
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public JsonNode consultarVersion(Long idFactura, Integer version) {
        var factura = facturas.findById(idFactura)
                .orElseThrow(() -> noEncontrada("No se encontró la factura."));
        int versionActual = factura.getVersion() == null ? 1 : factura.getVersion();

        if (versionActual == version) {
            return capturar(factura, versionActual, detalles.findByFacturaIdFactura(idFactura));
        }

        var archivada = versiones.findByFacturaIdFacturaAndVersion(idFactura, version)
                .orElseThrow(() -> noEncontrada("No se encontró esa versión de la factura."));

        try {
            return json.readTree(archivada.getContenido());
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("No se pudo leer la versión archivada.", ex);
        }
    }

    private ObjectNode capturar(FacturaProveedor factura, int version, List<DetalleFactura> lineas) {
        ObjectNode respuesta = json.valueToTree(new RegistrarFacturaResponse(
                factura.getIdFactura(), factura.getIdOrden(), factura.getIdProveedor(),
                factura.getNumero(), factura.getFechaEmision(), factura.getFechaRegistro(),
                factura.getCondicionPago(), factura.getMoneda(), factura.getMontoTotal(),
                factura.getMontoDeclarado(), factura.getEstado(), version));

        respuesta.set("detalles", json.valueToTree(lineas.stream().map(linea -> new LineaVersion(
                linea.getIdDetalleOrden(), linea.getIdProducto(), linea.getCantidad(),
                linea.getPrecio(), linea.getDescuento(), linea.getImpuestoAdicional(),
                linea.getSubtotal())).toList()));

        return respuesta;
    }

    private NegocioException invalida(String mensaje) {
        return new NegocioException(mensaje, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    private NegocioException noEncontrada(String mensaje) {
        return new NegocioException(mensaje, HttpStatus.NOT_FOUND);
    }

    private record LineaVersion(
            Long idDetalleOrden,
            Long idProducto,
            Integer cantidad,
            BigDecimal precioUnitario,
            BigDecimal descuento,
            BigDecimal impuestoAdicional,
            BigDecimal subtotal
    ) {
    }
}