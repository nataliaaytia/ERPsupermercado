package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.response.BusquedaFacturasResponse;
import com.sonic.erp.facturacionmatching.dto.response.BusquedaFacturasResponse.FacturaResumen;
import com.sonic.erp.facturacionmatching.entity.FacturaProveedor;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import com.sonic.erp.facturacionmatching.repository.FacturaProveedorRepository;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class BusquedaFacturasService {

    private final FacturaProveedorRepository facturas;

    @Transactional(readOnly = true)
    public BusquedaFacturasResponse buscar(
            String proveedor, String numero, String estado, int pagina, int tamano
    ) {
        if (pagina < 1 || tamano < 1 || tamano > 100) {
            throw new NegocioException(
                    "La página debe ser mayor o igual a 1 y el tamaño debe estar entre 1 y 100.",
                    HttpStatus.BAD_REQUEST);
        }
        if ((long) (pagina - 1) * tamano > Integer.MAX_VALUE) {
            throw new NegocioException("La página solicitada es demasiado alta.", HttpStatus.BAD_REQUEST);
        }

        String proveedorBuscado = minusculas(proveedor);
        String numeroBuscado = minusculas(numero);
        String estadoBuscado = minusculas(estado);

        Specification<FacturaProveedor> filtros = (factura, consulta, cb) -> {
            var condiciones = new ArrayList<Predicate>();

            if (!proveedorBuscado.isEmpty()) {
                String patron = contiene(proveedorBuscado);
                condiciones.add(cb.or(
                        cb.like(cb.lower(factura.get("razonSocialProveedor")), patron, '!'),
                        cb.like(cb.lower(factura.get("nitProveedor")), patron, '!')));
            }

            if (!numeroBuscado.isEmpty()) {
                condiciones.add(cb.like(
                        cb.lower(factura.get("numero")), contiene(numeroBuscado), '!'));
            }

            if (!estadoBuscado.isEmpty()) {
                condiciones.add(cb.equal(cb.lower(factura.get("estado")), estadoBuscado));
            }

            return cb.and(condiciones.toArray(Predicate[]::new));
        };

        var paginacion = PageRequest.of(pagina - 1, tamano, Sort.by(Sort.Direction.DESC, "idFactura"));
        var resultado = facturas.findAll(filtros, paginacion).map(factura -> new FacturaResumen(
                factura.getIdFactura(), factura.getNumero(), factura.getIdOrden(),
                factura.getIdProveedor(), factura.getRazonSocialProveedor(), factura.getNitProveedor(),
                factura.getFechaEmision(), factura.getEstado(),
                factura.getVersion() == null ? 1 : factura.getVersion(),
                factura.getMoneda(), factura.getMontoTotal()));

        return new BusquedaFacturasResponse(
                pagina, tamano, resultado.getTotalElements(), resultado.getTotalPages(),
                resultado.getContent());
    }

    private String minusculas(String valor) {
        return valor == null ? "" : valor.strip().toLowerCase(Locale.ROOT);
    }

    private String contiene(String texto) {
        return "%" + texto.replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%";
    }
}