package com.sonic.erp.facturacionmatching.service;

import com.sonic.erp.facturacionmatching.dto.request.RegistrarFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.request.ValidarImportesFacturaRequest;
import com.sonic.erp.facturacionmatching.dto.response.ValidacionImportesFacturaResponse;
import com.sonic.erp.facturacionmatching.dto.response.ValidacionImportesFacturaResponse.ImporteLinea;
import com.sonic.erp.facturacionmatching.exception.NegocioException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Service
public class ImportesFacturaService {

    private static final int DECIMALES_BOB = 2;
    private static final BigDecimal CERO = new BigDecimal("0.00");
    private static final BigDecimal MAXIMO_MONTO = new BigDecimal("9999999999999999.99");

    public ImporteLinea calcularLinea(RegistrarFacturaRequest.Linea linea) {
        BigDecimal bruto = linea.precioUnitario()
                .multiply(BigDecimal.valueOf(linea.cantidad()))
                .setScale(DECIMALES_BOB, RoundingMode.HALF_UP);
        BigDecimal descuento = aCentavos(linea.descuento());
        BigDecimal impuesto = aCentavos(linea.impuestoAdicional());

        if (descuento.compareTo(bruto) > 0) {
            throw new NegocioException(
                    "El descuento de la línea " + linea.idDetalleOrden() + " supera su importe.",
                    HttpStatus.UNPROCESSABLE_ENTITY);
        }

        BigDecimal subtotal = bruto.subtract(descuento);
        return new ImporteLinea(
                linea.idDetalleOrden(), bruto, descuento, impuesto, subtotal, subtotal.add(impuesto));
    }

    public void validarLimiteTotal(BigDecimal total) {
        if (total.compareTo(MAXIMO_MONTO) > 0) {
            throw new NegocioException(
                    "El total supera el importe máximo admitido.",
                    HttpStatus.UNPROCESSABLE_ENTITY);
        }
    }

    public ValidacionImportesFacturaResponse validar(ValidarImportesFacturaRequest datos) {
        var detalles = new ArrayList<ImporteLinea>();
        BigDecimal bruto = CERO;
        BigDecimal descuentos = CERO;
        BigDecimal impuestos = CERO;
        BigDecimal subtotal = CERO;

        for (var linea : datos.detalles()) {
            var calculada = calcularLinea(linea);
            detalles.add(calculada);
            bruto = bruto.add(calculada.bruto());
            descuentos = descuentos.add(calculada.descuento());
            impuestos = impuestos.add(calculada.impuesto());
            subtotal = subtotal.add(calculada.subtotal());
        }

        BigDecimal total = subtotal.add(impuestos);
        validarLimiteTotal(total);

        var errores = new ArrayList<String>();
        if (total.signum() <= 0) {
            errores.add("El total calculado debe ser mayor a cero.");
        }

        BigDecimal declarado = datos.totalDeclarado() == null
                ? null : aCentavos(datos.totalDeclarado());
        BigDecimal diferencia = declarado == null ? null : declarado.subtract(total);

        if (declarado == null) {
            errores.add("Falta el total declarado del documento.");
        } else if (declarado.signum() <= 0) {
            errores.add("El total declarado debe ser mayor a cero.");
        } else if (diferencia.signum() != 0) {
            errores.add("El total declarado no coincide con el total calculado.");
        }

        return new ValidacionImportesFacturaResponse(
                datos.moneda() == null ? "BOB" : datos.moneda(),
                errores.isEmpty(),
                bruto, descuentos, impuestos, subtotal, total, declarado, diferencia,
                List.copyOf(errores), List.copyOf(detalles));
    }

    private BigDecimal aCentavos(BigDecimal importe) {
        return importe == null ? CERO : importe.setScale(DECIMALES_BOB, RoundingMode.HALF_UP);
    }
}