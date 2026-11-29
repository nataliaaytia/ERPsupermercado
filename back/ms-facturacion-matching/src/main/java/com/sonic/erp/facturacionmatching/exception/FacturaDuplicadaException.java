package com.sonic.erp.facturacionmatching.exception;

import lombok.Getter;

@Getter
public class FacturaDuplicadaException extends RuntimeException {

    private final Long idProveedor;
    private final String numeroFactura;

    public FacturaDuplicadaException(Long idProveedor, String numeroFactura, Throwable causa) {
        super("Ya existe una factura de este proveedor con ese número.", causa);
        this.idProveedor = idProveedor;
        this.numeroFactura = numeroFactura;
    }
}