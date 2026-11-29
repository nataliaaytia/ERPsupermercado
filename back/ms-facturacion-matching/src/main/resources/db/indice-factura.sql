CREATE UNIQUE INDEX IF NOT EXISTS ux_factura_proveedor_numero_normalizado
    ON factura_proveedor (id_proveedor, UPPER(BTRIM(numero)));