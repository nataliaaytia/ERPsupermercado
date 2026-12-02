package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.DecisionFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ResultadoMatchingRequest;
import com.sonic.erp.facturacionmatching.dto.response.DecisionFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;

/**
 * SCRUM-680, 681 y 682: resultado del matching, devolución para corrección y
 * aprobación de la versión conciliada. Cada operación es por versión y no
 * se duplica si se repite.
 */
@Service
@RequiredArgsConstructor
public class DecisionFacturaService {

    private static final ZoneId ZONA = ZoneId.of("America/La_Paz");
    private static final String CONFORME = "CONFORME";
    private static final String OBSERVADA = "OBSERVADA";
    private static final String APROBADA = "APROBADA";
    private static final String AJUSTADA_PARCIAL = "AJUSTADA_PARCIAL";

    private final FacturaProveedorRepository facturas;
    private final ValidacionMatchingRepository validaciones;

    /** SCRUM-682: guarda un resultado conforme u observado para la versión remitida. */
    @Transactional
    public DecisionFacturaResponse registrarResultado(Long idFactura, ResultadoMatchingRequest datos) {
        var factura = buscar(idFactura);
        exigirVersion(factura, datos.versionFactura());
        exigirEstado(factura, "REGISTRADA", AJUSTADA_PARCIAL, APROBADA);

        // El mismo intento enviado dos veces no crea otro registro.
        var existente = validaciones.findFirstByFacturaIdFacturaAndVersionFacturaAndIntentoAndResultadoIn(
                idFactura, datos.versionFactura(), datos.intento(), List.of(CONFORME, OBSERVADA));
        if (existente.isPresent()) {
            return respuesta(factura, existente.get());
        }

        var validacion = new ValidacionMatching();
        validacion.setFactura(factura);
        validacion.setIdOrden(factura.getIdOrden());
        validacion.setFechaValidacion(LocalDateTime.now(ZONA));
        validacion.setVersionFactura(datos.versionFactura());
        validacion.setIntento(datos.intento());
        validacion.setTotalOrden(datos.totalOrden());
        validacion.setTotalFacturado(datos.totalFacturado());
        validacion.setResultado(Boolean.TRUE.equals(datos.conforme()) ? CONFORME : OBSERVADA);
        validacion.setObservacion(recortar(datos.observacion(), 1000));
        validacion.setResponsable(recortar(datos.responsable(), 100));
        validaciones.save(validacion);

        // Un nuevo resultado deja sin efecto una aprobación anterior de la misma versión.
        if (APROBADA.equalsIgnoreCase(factura.getEstado())) {
            factura.setEstado("REGISTRADA");
            facturas.save(factura);
        }
        return respuesta(factura, validacion);
    }

    /** SCRUM-680: devuelve una versión observada; la factura vuelve a ser editable. */
    @Transactional
    public DecisionFacturaResponse devolver(Long idFactura, DecisionFacturaRequest datos) {
        var factura = buscar(idFactura);
        exigirVersion(factura, datos.versionEsperada());
        String motivo = datos.motivo() == null ? "" : datos.motivo().trim();
        if (motivo.length() < 10) {
            throw invalida("Escribe el motivo de la devolución (al menos 10 caracteres).");
        }
        if ("BORRADOR".equalsIgnoreCase(factura.getEstado())) {
            return respuesta(factura, null);
        }
        exigirEstado(factura, "REGISTRADA");
        var ultima = ultimaValidacion(factura);
        if (ultima == null || !OBSERVADA.equalsIgnoreCase(ultima.getResultado())) {
            throw invalida("Solo se devuelven facturas con un resultado de matching observado.");
        }

        factura.setEstado("BORRADOR");
        factura.setObservacion(recortar(motivo, 1000));
        facturas.save(factura);
        return respuesta(factura, ultima);
    }

    /** SCRUM-681: aprueba la versión con matching conforme vigente. */
    @Transactional
    public DecisionFacturaResponse aprobar(Long idFactura, DecisionFacturaRequest datos) {
        var factura = buscar(idFactura);
        exigirVersion(factura, datos.versionEsperada());
        var ultima = ultimaValidacion(factura);
        if (APROBADA.equalsIgnoreCase(factura.getEstado()) && ultima != null
                && APROBADA.equalsIgnoreCase(ultima.getResultado())) {
            return respuesta(factura, ultima);
        }
        // Una nota de crédito aplicada deja la factura en ajuste parcial: igual puede aprobarse.
        exigirEstado(factura, "REGISTRADA", AJUSTADA_PARCIAL);
        if (ultima == null || !CONFORME.equalsIgnoreCase(ultima.getResultado())) {
            throw invalida("La versión no tiene un matching conforme vigente.");
        }

        var aprobacion = new ValidacionMatching();
        aprobacion.setFactura(factura);
        aprobacion.setIdOrden(factura.getIdOrden());
        aprobacion.setFechaValidacion(LocalDateTime.now(ZONA));
        aprobacion.setVersionFactura(ultima.getVersionFactura());
        aprobacion.setIntento(ultima.getIntento());
        aprobacion.setTotalOrden(ultima.getTotalOrden());
        aprobacion.setTotalFacturado(ultima.getTotalFacturado());
        aprobacion.setResultado(APROBADA);
        aprobacion.setObservacion(recortar(datos.motivo(), 1000));
        aprobacion.setResponsable(recortar(datos.responsable(), 100));
        validaciones.save(aprobacion);

        factura.setEstado(APROBADA);
        facturas.save(factura);
        return respuesta(factura, aprobacion);
    }

    private FacturaProveedor buscar(Long idFactura) {
        return facturas.findById(idFactura)
                .orElseThrow(() -> new NegocioException("No se encontró la factura.", HttpStatus.NOT_FOUND));
    }

    private ValidacionMatching ultimaValidacion(FacturaProveedor factura) {
        return validaciones.findTopByFacturaIdFacturaAndVersionFacturaOrderByIdValidacionDesc(
                factura.getIdFactura(), versionDe(factura)).orElse(null);
    }

    private void exigirVersion(FacturaProveedor factura, Integer version) {
        if (!versionDe(factura).equals(version)) {
            throw new NegocioException(
                    "La factura cambió (versión actual " + versionDe(factura) + "). Actualiza la pantalla.",
                    HttpStatus.CONFLICT);
        }
    }

    private void exigirEstado(FacturaProveedor factura, String... permitidos) {
        for (String estado : permitidos) {
            if (estado.equalsIgnoreCase(factura.getEstado())) {
                return;
            }
        }
        throw invalida("La factura no está disponible para esta acción (estado " + factura.getEstado() + ").");
    }

    private Integer versionDe(FacturaProveedor factura) {
        return factura.getVersion() == null ? 1 : factura.getVersion();
    }

    private String recortar(String texto, int maximo) {
        if (texto == null || texto.isBlank()) {
            return null;
        }
        String limpio = texto.trim();
        return limpio.length() > maximo ? limpio.substring(0, maximo) : limpio;
    }

    private NegocioException invalida(String mensaje) {
        return new NegocioException(mensaje, HttpStatus.UNPROCESSABLE_ENTITY);
    }

    private DecisionFacturaResponse respuesta(FacturaProveedor factura, ValidacionMatching validacion) {
        return new DecisionFacturaResponse(
                factura.getIdFactura(), versionDe(factura), factura.getEstado(),
                validacion == null ? null : validacion.getResultado(),
                validacion == null ? null : validacion.getIntento(),
                validacion == null ? LocalDateTime.now(ZONA) : validacion.getFechaValidacion());
    }
}
