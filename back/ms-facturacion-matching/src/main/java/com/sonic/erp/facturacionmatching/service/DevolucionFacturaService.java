
package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.DevolverFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.DevolucionFacturaResponse;
import com.sonic.erp.facturacionmatching.entity.DevolucionFactura;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.DevolucionFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class DevolucionFacturaService {

    private final FacturaProveedorRepository facturas;
    private final DevolucionFacturaRepository devoluciones;
    private final DiscrepanciasCantidadService discrepancias;

    @Transactional
    public DevolucionFacturaResponse devolver(
            Long idFactura,
            DevolverFacturaRequest request
    ) {

        var factura = facturas.findByIdForUpdate(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura.",
                        HttpStatus.NOT_FOUND
                ));

        if (!"REGISTRADA".equalsIgnoreCase(factura.getEstado())) {
            throw new NegocioException(
                    "Solo se pueden devolver facturas registradas.",
                    HttpStatus.CONFLICT
            );
        }

        var analisis = discrepancias.analizar(idFactura);

        if (analisis.conforme()) {
            throw new NegocioException(
                    "No se puede devolver una factura sin discrepancias.",
                    HttpStatus.UNPROCESSABLE_ENTITY
            );
        }

        int versionActual = factura.getVersion() == null
                ? 1
                : factura.getVersion();

        var devolucion = new DevolucionFactura();

        devolucion.setFactura(factura);
        devolucion.setMotivo(request.motivo().trim());
        devolucion.setVersionFactura(versionActual);

        var guardada = devoluciones.save(devolucion);

        factura.setEstado("BORRADOR");

        facturas.save(factura);

        return convertir(guardada);
    }

    @Transactional(readOnly = true)
    public List<DevolucionFacturaResponse> historial(Long idFactura) {

        if (!facturas.existsById(idFactura)) {
            throw new NegocioException(
                    "No se encontró la factura.",
                    HttpStatus.NOT_FOUND
            );
        }

        return devoluciones
                .findByFacturaIdFacturaOrderByFechaDevolucionDesc(idFactura)
                .stream()
                .map(this::convertir)
                .toList();
    }

    private DevolucionFacturaResponse convertir(
            DevolucionFactura devolucion
    ) {

        return new DevolucionFacturaResponse(
                devolucion.getIdDevolucion(),
                devolucion.getFactura().getIdFactura(),
                devolucion.getVersionFactura(),
                devolucion.getMotivo(),
                devolucion.getFechaDevolucion(),
                devolucion.getResponsable()
        );
    }
}
