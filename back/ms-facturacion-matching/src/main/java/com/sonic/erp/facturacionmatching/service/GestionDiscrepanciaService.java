
package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.GestionDiscrepanciaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ResolverDiscrepanciaRequest;
import com.sonic.erp.facturacionmatching.dto.response.GestionDiscrepanciaResponse;
import com.sonic.erp.facturacionmatching.entity.GestionDiscrepancia;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import com.sonic.erp.facturacionmatching.repository.GestionDiscrepanciaRepository;
import com.sonic.erp.facturacionmatching.repository.ValidacionMatchingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class GestionDiscrepanciaService {

    private final GestionDiscrepanciaRepository gestiones;
    private final FacturaProveedorRepository facturas;
    private final ValidacionMatchingRepository validaciones;

    @Transactional
    public GestionDiscrepanciaResponse registrar(
            Long idFactura,
            GestionDiscrepanciaRequest request) {

        if (request == null) {
            throw new NegocioException(
                    "La solicitud no puede estar vacía.",
                    HttpStatus.BAD_REQUEST
            );
        }

        var factura = facturas.findById(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura.",
                        HttpStatus.NOT_FOUND
                ));

        if (request.idDetalleOrden() == null
                || request.idProducto() == null
                || request.motivo() == null
                || request.motivo().isBlank()
                || request.responsable() == null
                || request.responsable().isBlank()) {

            throw new NegocioException(
                    "Debe especificar línea, producto, motivo y responsable.",
                    HttpStatus.BAD_REQUEST
            );
        }

        GestionDiscrepancia gestion = new GestionDiscrepancia();

        gestion.setFactura(factura);
        gestion.setIdDetalleOrden(request.idDetalleOrden());
        gestion.setIdProducto(request.idProducto());
        gestion.setMotivo(request.motivo().trim());
        gestion.setResponsable(request.responsable().trim());
        gestion.setEvidencia(request.evidencia());
        gestion.setEstado("PENDIENTE");
        gestion.setFechaRegistro(LocalDateTime.now());

        return convertir(gestiones.save(gestion));
    }

    @Transactional
    public GestionDiscrepanciaResponse resolver(
            Long idGestion,
            ResolverDiscrepanciaRequest request) {

        if (request == null
                || request.justificacionCierre() == null
                || request.justificacionCierre().isBlank()
                || request.responsable() == null
                || request.responsable().isBlank()) {

            throw new NegocioException(
                    "Debe proporcionar responsable y justificación de cierre.",
                    HttpStatus.BAD_REQUEST
            );
        }

        GestionDiscrepancia gestion = gestiones.findById(idGestion)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la gestión de discrepancia.",
                        HttpStatus.NOT_FOUND
                ));

        if ("RESUELTA".equalsIgnoreCase(gestion.getEstado())) {
            throw new NegocioException(
                    "La discrepancia ya se encuentra resuelta.",
                    HttpStatus.CONFLICT
            );
        }

        var factura = gestion.getFactura();

        if (factura.getVersion() == null) {
            throw new NegocioException(
                    "La factura no tiene una versión definida.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        var validacion = validaciones
                .findTopByFacturaIdFacturaAndVersionFacturaOrderByFechaValidacionDesc(
                        factura.getIdFactura(),
                        factura.getVersion()
                )
                .orElseThrow(() -> new NegocioException(
                        "La factura no cuenta con una evaluación de matching para su versión actual.",
                        HttpStatus.CONFLICT
                ));

        if (!"CONFORME".equalsIgnoreCase(validacion.getResultado())) {
            throw new NegocioException(
                    "No se puede resolver la discrepancia: la factura no tiene un matching CONFORME en su versión actual.",
                    HttpStatus.CONFLICT
            );
        }

        gestion.setEstado("RESUELTA");
        gestion.setFechaCierre(LocalDateTime.now());
        gestion.setJustificacionCierre(request.justificacionCierre().trim());
        gestion.setResponsable(request.responsable().trim());

        if (request.evidencia() != null && !request.evidencia().isBlank()) {
            gestion.setEvidencia(request.evidencia().trim());
        }

        return convertir(gestiones.save(gestion));
    }

    @Transactional(readOnly = true)
    public List<GestionDiscrepanciaResponse> consultarPorFactura(Long idFactura) {

        if (!facturas.existsById(idFactura)) {
            throw new NegocioException(
                    "No se encontró la factura.",
                    HttpStatus.NOT_FOUND
            );
        }

        return gestiones.findByFacturaIdFacturaOrderByFechaRegistroDesc(idFactura)
                .stream()
                .map(this::convertir)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<GestionDiscrepanciaResponse> consultarTodas() {

        return gestiones.findAllByOrderByFechaRegistroDesc()
                .stream()
                .map(this::convertir)
                .toList();
    }

    private GestionDiscrepanciaResponse convertir(GestionDiscrepancia gestion) {

        return new GestionDiscrepanciaResponse(
                gestion.getIdGestion(),
                gestion.getFactura().getIdFactura(),
                gestion.getIdDetalleOrden(),
                gestion.getIdProducto(),
                gestion.getMotivo(),
                gestion.getResponsable(),
                gestion.getEvidencia(),
                gestion.getEstado(),
                gestion.getFechaRegistro(),
                gestion.getFechaCierre(),
                gestion.getJustificacionCierre()
        );
    }
}
