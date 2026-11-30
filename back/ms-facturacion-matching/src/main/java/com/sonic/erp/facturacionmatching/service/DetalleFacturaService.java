package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.FacturaDetalleResponse;
import com.sonic.erp.facturacionmatching.entity.DetalleFactura;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.integration.ReferenciasFacturaClient;
import com.sonic.erp.facturacionmatching.repository.DetalleFacturaRepository;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;

@Service
@RequiredArgsConstructor
public class DetalleFacturaService {

    private final FacturaProveedorRepository facturas;
    private final DetalleFacturaRepository detalles;
    private final ReferenciasFacturaClient referencias;

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
    public FacturaDetalleResponse consultar(Long idFactura) {
        var factura = facturas.findById(idFactura)
                .orElseThrow(() -> new NegocioException(
                        "No se encontró la factura.", HttpStatus.NOT_FOUND));

        var lineas = detalles.findByFacturaIdFactura(idFactura).stream()
                .sorted(Comparator.comparing(DetalleFactura::getIdDetalleOrden))
                .map(linea -> new FacturaDetalleResponse.Linea(
                        linea.getIdDetalleOrden(), linea.getIdProducto(),
                        linea.getDescripcion(), linea.getCantidad(), linea.getPrecio(),
                        linea.getDescuento(), linea.getImpuestoAdicional(), linea.getSubtotal()))
                .toList();

        var orden = referencias.consultarOrden(factura.getIdOrden());
        var proveedor = new FacturaDetalleResponse.Proveedor(
                factura.getIdProveedor(), factura.getNitProveedor(),
                factura.getRazonSocialProveedor());

        return new FacturaDetalleResponse(
                factura.getIdFactura(), factura.getNumero(),
                factura.getVersion() == null ? 1 : factura.getVersion(),
                factura.getEstado(), factura.getFechaEmision(), factura.getFechaRegistro(),
                factura.getCondicionPago(), factura.getMoneda(),
                factura.getMontoTotal(), factura.getMontoDeclarado(),
                proveedor, new FacturaDetalleResponse.Orden(factura.getIdOrden(), orden.numero()),
                lineas);
    }
}