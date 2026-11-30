package com.sonic.erp.facturacionmatching.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest.Linea;
import com.sonic.erp.facturacionmatching.dto.request.ValidarImportesFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.FacturaDetalleResponse;
import com.sonic.erp.facturacionmatching.dto.response.RemisionMatchingResponse;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.RemisionMatching;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient.LineaOrden;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.RemisionMatchingRepository;
import com.sonic.erp.facturacionmatching.repository.DevolucionFacturaRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.Objects;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class RemisionMatchingService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final RemisionMatchingRepository remisiones;
    private final ReferenciasFacturaClient referencias;
    private final ImportesFacturaService importes;
    private final ObjectMapper json;
    private final DistribucionRecepcionesService distribucionRecepciones;
    private final DevolucionFacturaRepository devoluciones;

    @Transactional
    public Resultado remitir(Long idFactura, Integer versionEsperada) {

        var factura = facturas.findByIdForUpdate(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura.",
                        HttpStatus.NOT_FOUND
                ));

        int versionActual = factura.getVersion() == null
                ? 1
                : factura.getVersion();

        if (versionActual != versionEsperada) {
            throw new NegocioException(
                    "La versión de la factura cambió. Vuelve a abrir su detalle.",
                    HttpStatus.CONFLICT
            );
        }

        /*
         * Bloqueo de una versión que haya sido devuelta.
         * Esta versión debe ser editada para generar una nueva versión
         * antes de poder remitirse nuevamente.
         */
        if (devoluciones.existsByFacturaIdFacturaAndVersionFactura(
                idFactura,
                versionActual
        )) {
            throw new NegocioException(
                    "Esta versión de la factura fue devuelta para corrección. "
                            + "Edita la factura para generar una nueva versión "
                            + "antes de remitirla nuevamente a Matching.",
                    HttpStatus.CONFLICT
            );
        }

        var anterior = remisiones.findByFacturaIdFacturaAndVersionFactura(
                idFactura,
                versionEsperada
        );

        if (anterior.isPresent()) {
            return new Resultado(leer(anterior.get()), false);
        }

        if (!"BORRADOR".equalsIgnoreCase(factura.getEstado())) {
            throw new NegocioException(
                    "Solo se puede remitir una factura en borrador.",
                    HttpStatus.CONFLICT
            );
        }

        validarCabecera(factura);

        var orden = referencias.consultarOrden(factura.getIdOrden());

        if (vacio(orden.numero())
                || orden.detalles() == null
                || !Objects.equals(
                factura.getIdProveedor(),
                orden.proveedorId()
        )) {
            throw invalida(
                    "La orden no tiene una referencia válida para esta factura."
            );
        }

        var lineasGuardadas = detalles.findByFacturaIdFactura(idFactura)
                .stream()
                .sorted(Comparator.comparing(
                        DetalleFactura::getIdDetalleOrden
                ))
                .toList();

        if (lineasGuardadas.isEmpty()) {
            throw invalida("La factura debe tener al menos una línea.");
        }

        var lineasOrden = orden.detalles().stream().collect(
                Collectors.toMap(
                        LineaOrden::idDetalle,
                        LineaOrden::productoId
                )
        );

        var idsUsados = new HashSet<Long>();
        var entradas = new ArrayList<Linea>();
        var lineasRemitidas = new ArrayList<FacturaDetalleResponse.Linea>();

        for (var linea : lineasGuardadas) {

            Long idLinea = linea.getIdDetalleOrden();

            if (!lineasOrden.containsKey(idLinea)
                    || !Objects.equals(
                    linea.getIdProducto(),
                    lineasOrden.get(idLinea)
            )
                    || !idsUsados.add(idLinea)) {
                throw invalida(
                        "Las líneas deben pertenecer a la orden y no repetirse."
                );
            }

            if (linea.getCantidad() == null
                    || linea.getCantidad() <= 0
                    || linea.getPrecio() == null
                    || linea.getPrecio().signum() <= 0
                    || negativo(linea.getDescuento())
                    || negativo(linea.getImpuestoAdicional())) {
                throw invalida(
                        "La línea " + idLinea
                                + " tiene importes o cantidades inválidos."
                );
            }

            entradas.add(new Linea(
                    idLinea,
                    linea.getCantidad(),
                    linea.getPrecio(),
                    linea.getDescuento(),
                    linea.getImpuestoAdicional()
            ));

            lineasRemitidas.add(new FacturaDetalleResponse.Linea(
                    idLinea,
                    linea.getIdProducto(),
                    linea.getDescripcion(),
                    linea.getCantidad(),
                    linea.getPrecio(),
                    linea.getDescuento(),
                    linea.getImpuestoAdicional(),
                    linea.getSubtotal()
            ));
        }

        var calculo = importes.validar(
                new ValidarImportesFacturaRequest(
                        factura.getMoneda(),
                        factura.getMontoDeclarado(),
                        entradas
                )
        );

        if (!calculo.conforme()) {
            throw invalida(String.join(" ", calculo.errores()));
        }

        if (factura.getMontoTotal() == null
                || factura.getMontoTotal().compareTo(calculo.total()) != 0) {
            throw invalida(
                    "El total guardado no coincide con el total recalculado."
            );
        }

        for (int i = 0; i < lineasGuardadas.size(); i++) {

            var linea = lineasGuardadas.get(i);

            if (linea.getSubtotal() == null
                    || linea.getSubtotal().compareTo(
                    calculo.detalles().get(i).subtotal()
            ) != 0) {
                throw invalida(
                        "El subtotal guardado de la línea "
                                + linea.getIdDetalleOrden()
                                + " no coincide con el cálculo."
                );
            }
        }

        /*
         * Distribución y reserva de cantidades recibidas y autorizadas.
         * Se ejecuta dentro de la transacción de la remisión.
         */
        distribucionRecepciones.distribuirFactura(
                factura,
                lineasGuardadas
        );

        factura.setEstado("REGISTRADA");

        var copia = new FacturaDetalleResponse(
                idFactura,
                factura.getNumero(),
                versionActual,
                factura.getEstado(),
                factura.getFechaEmision(),
                factura.getFechaRegistro(),
                factura.getCondicionPago(),
                factura.getMoneda(),
                factura.getMontoTotal(),
                factura.getMontoDeclarado(),
                new FacturaDetalleResponse.Proveedor(
                        factura.getIdProveedor(),
                        factura.getNitProveedor(),
                        factura.getRazonSocialProveedor()
                ),
                new FacturaDetalleResponse.Orden(
                        factura.getIdOrden(),
                        orden.numero()
                ),
                lineasRemitidas
        );

        var remision = remisiones.save(
                new RemisionMatching(
                        factura,
                        versionActual,
                        LocalDateTime.now(ZONA),
                        json.valueToTree(copia).toString()
                )
        );

        return new Resultado(respuesta(remision, copia), true);
    }

    @Transactional(readOnly = true)
    public RemisionMatchingResponse consultar(
            Long idFactura,
            Integer version
    ) {
        return remisiones
                .findByFacturaIdFacturaAndVersionFactura(idFactura, version)
                .map(this::leer)
                .orElseThrow(() -> new NegocioException(
                        "Esa versión de la factura no fue remitida a Matching.",
                        HttpStatus.NOT_FOUND
                ));
    }

    private void validarCabecera(FacturaProveedor factura) {

        if (factura.getIdOrden() == null
                || factura.getIdProveedor() == null
                || vacio(factura.getNumero())
                || vacio(factura.getCondicionPago())
                || vacio(factura.getNitProveedor())
                || vacio(factura.getRazonSocialProveedor())
                || factura.getFechaEmision() == null
                || !"BOB".equals(factura.getMoneda())) {
            throw invalida(
                    "Completa los datos de la factura, del proveedor y de la orden."
            );
        }

        if (factura.getFechaEmision().isAfter(LocalDate.now(ZONA))) {
            throw invalida("La fecha de emisión no puede ser futura.");
        }
    }

    private RemisionMatchingResponse leer(RemisionMatching remision) {
        try {
            var copia = json.readValue(
                    remision.getContenido(),
                    FacturaDetalleResponse.class
            );

            return respuesta(remision, copia);

        } catch (JsonProcessingException ex) {
            throw new IllegalStateException(
                    "No se pudo leer la factura remitida.",
                    ex
            );
        }
    }

    private RemisionMatchingResponse respuesta(
            RemisionMatching remision,
            FacturaDetalleResponse copia
    ) {
        String referencia = "FAC-"
                + copia.idFactura()
                + "-V"
                + remision.getVersionFactura();

        return new RemisionMatchingResponse(
                remision.getIdRemision(),
                copia.idFactura(),
                remision.getVersionFactura(),
                referencia,
                copia.orden().idOrden(),
                copia.orden().numero(),
                remision.getFechaRemision(),
                copia
        );
    }

    private boolean vacio(String valor) {
        return valor == null || valor.isBlank();
    }

    private boolean negativo(BigDecimal valor) {
        return valor != null && valor.signum() < 0;
    }

    private NegocioException invalida(String mensaje) {
        return new NegocioException(
                mensaje,
                HttpStatus.UNPROCESSABLE_ENTITY
        );
    }

    public record Resultado(
            RemisionMatchingResponse remision,
            boolean creada
    ) {
    }
}