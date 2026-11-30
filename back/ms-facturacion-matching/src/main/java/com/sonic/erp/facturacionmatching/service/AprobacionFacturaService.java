
package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.AprobacionFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.AprobacionFactura;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.entity.ValidacionMatching;
import com.sonic.erp.facturacionmatching.repository.AprobacionFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
import com.sonic.erp.facturacionmatching.repository.RemisionMatchingRepository;
import com.sonic.erp.facturacionmatching.repository.DevolucionFacturaRepository;
import com.sonic.erp.facturacionmatching.exception.NegocioException;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;

@Service
public class AprobacionFacturaService {

    private final FacturaProveedorRepository facturas;
    private final AprobacionFacturaRepository aprobaciones;
    private final ValidacionMatchingRepository validaciones;
    private final RemisionMatchingRepository remisiones;
    private final DevolucionFacturaRepository devoluciones;

    public AprobacionFacturaService(
            FacturaProveedorRepository facturas,
            AprobacionFacturaRepository aprobaciones,
            ValidacionMatchingRepository validaciones,
            RemisionMatchingRepository remisiones,
            DevolucionFacturaRepository devoluciones) {

        this.facturas = facturas;
        this.aprobaciones = aprobaciones;
        this.validaciones = validaciones;
        this.remisiones = remisiones;
        this.devoluciones = devoluciones;
    }

    @Transactional
    public AprobacionFacturaResponse aprobar(Long idFactura, Integer versionEsperada) {

        // 1. Buscar y bloquear la factura
        FacturaProveedor factura = facturas.findByIdForUpdate(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura con ID " + idFactura,
                        HttpStatus.NOT_FOUND));

        // 2. Verificar la versión actual
        Integer versionActual = factura.getVersion();

        if (versionActual == null || !versionActual.equals(versionEsperada)) {
            throw new NegocioException(
                    "La versión enviada no corresponde a la versión actual de la factura",
                    HttpStatus.CONFLICT);
        }

        // 3. Verificar que la versión no haya sido aprobada anteriormente
        if (aprobaciones.existsByFacturaIdFacturaAndVersionFactura(
                idFactura, versionActual)) {

            throw new NegocioException(
                    "Esta versión de la factura ya fue aprobada",
                    HttpStatus.CONFLICT);
        }

        // 4. Verificar que la versión no haya sido devuelta
        if (devoluciones.existsByFacturaIdFacturaAndVersionFactura(
                idFactura, versionActual)) {

            throw new NegocioException(
                    "No se puede aprobar una versión que fue devuelta para corrección",
                    HttpStatus.CONFLICT);
        }

        // 5. Verificar que exista una remisión de matching para la versión
        remisiones.findByFacturaIdFacturaAndVersionFactura(
                        idFactura, versionActual)
                .orElseThrow(() -> new NegocioException(
                        "La factura no tiene remisión de matching para esta versión",
                        HttpStatus.CONFLICT));

        // 6. Obtener la última validación de matching de la versión
        ValidacionMatching validacion = validaciones
                .findTopByFacturaIdFacturaAndVersionFacturaOrderByFechaValidacionDesc(
                        idFactura, versionActual)
                .orElseThrow(() -> new NegocioException(
                        "La factura no tiene una validación matching para esta versión",
                        HttpStatus.CONFLICT));

        // 7. Verificar que el matching sea CONFORME
        if (validacion.getResultado() == null
                || !validacion.getResultado().trim().equalsIgnoreCase("CONFORME")) {

            throw new NegocioException(
                    "La última validación matching de esta versión no es conforme",
                    HttpStatus.CONFLICT);
        }

        // 8. Registrar la aprobación
        // Registro temporal mientras no se integra la autenticación JWT
        String aprobador = "APROBADOR_SIN_AUTENTICACION_JWT";

        AprobacionFactura aprobacion = new AprobacionFactura(
                factura,
                versionActual,
                LocalDateTime.now(),
                aprobador,
                validacion.getIdValidacion(),
                validacion.getResultado()
        );

        // 9. Guardar el registro de aprobación
        AprobacionFactura guardada = aprobaciones.save(aprobacion);

        // 10. Retornar respuesta
        return new AprobacionFacturaResponse(guardada);
    }

    @Transactional(readOnly = true)
    public AprobacionFacturaResponse consultar(Long idFactura, Integer versionFactura) {

        AprobacionFactura aprobacion = aprobaciones
                .findByFacturaIdFacturaAndVersionFactura(idFactura, versionFactura)
                .orElseThrow(() -> new NegocioException(
                        "No existe aprobación para la factura " + idFactura
                                + " en la versión " + versionFactura,
                        HttpStatus.NOT_FOUND));

        return new AprobacionFacturaResponse(aprobacion);
    }
}
