import type { DetalleFactura, Factura } from '../tipos';

/** Convierte importes BOB válidos a centavos, sin aceptar fracciones de centavo. */
export function centavos(valor: number): number | null {
  const entero = Math.round(valor * 100);
  return Number.isFinite(valor) && valor >= 0 && Number.isSafeInteger(entero) &&
    Math.abs(valor - entero / 100) < 1e-8 ? entero : null;
}

export function calcularImportesLinea(cantidad: number, precio: number, descuento: number, impuesto = 0) {
  const p = centavos(precio), d = centavos(descuento), i = centavos(impuesto);
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0 || p === null || p <= 0 || d === null || i === null) return null;
  const bruto = cantidad * p;
  if (!Number.isSafeInteger(bruto) || d > bruto || !Number.isSafeInteger(bruto - d + i)) return null;
  return { bruto: bruto / 100, descuento: d / 100, impuesto: i / 100, subtotal: (bruto - d) / 100, total: (bruto - d + i) / 100 };
}

type LineaImporte = Pick<DetalleFactura, 'descripcion' | 'cantidad' | 'precioUnitario' | 'descuento' | 'impuestoAdicional' | 'subtotal'>;

/** Una sola regla de cálculo para captura, consulta y futura remisión. */
export function validarImportesFactura(detalles: LineaImporte[], totalDeclarado?: number, registrado?: Pick<Factura, 'total' | 'subtotalBruto' | 'descuentoTotal' | 'impuestoTotal'>) {
  const errores: string[] = [];
  let bruto = 0, descuentos = 0, impuestos = 0, total = 0;
  if (!detalles.length) errores.push('Ingresa al menos un producto facturado.');
  for (const linea of detalles) {
    const calculo = calcularImportesLinea(linea.cantidad, linea.precioUnitario, linea.descuento ?? 0, linea.impuestoAdicional ?? 0);
    if (!calculo) {
      errores.push(`${linea.descripcion}: cantidad, precio, descuento o impuesto no válido.`);
      continue;
    }
    if (centavos(linea.subtotal) !== centavos(calculo.subtotal)) errores.push(`${linea.descripcion}: el subtotal guardado no coincide con el cálculo.`);
    bruto += Math.round(calculo.bruto * 100);
    descuentos += Math.round(calculo.descuento * 100);
    impuestos += Math.round(calculo.impuesto * 100);
    total += Math.round(calculo.total * 100);
  }
  if (![bruto, descuentos, impuestos, total].every(Number.isSafeInteger) || total <= 0) errores.push('El total debe ser positivo y estar dentro del rango permitido.');
  if (registrado) {
    const campos = [[registrado.total, total, 'Total guardado'], [registrado.subtotalBruto, bruto, 'Subtotal bruto'], [registrado.descuentoTotal, descuentos, 'Descuentos'], [registrado.impuestoTotal, impuestos, 'Impuestos']] as const;
    for (const [valor, esperado, nombre] of campos) {
      if (valor !== undefined && centavos(valor) !== esperado) errores.push(`${nombre}: no coincide con los importes recalculados.`);
    }
  }
  const declarado = totalDeclarado === undefined ? null : centavos(totalDeclarado);
  const diferencia = declarado === null ? null : (declarado - total) / 100;
  if (totalDeclarado === undefined) errores.push('Falta el total declarado del documento.');
  else if (declarado === null || declarado <= 0) errores.push('El total declarado debe ser positivo y tener hasta dos decimales.');
  else if (diferencia !== 0) errores.push('El total declarado no coincide con el total calculado.');
  return { conforme: errores.length === 0, errores, bruto: bruto / 100, descuentos: descuentos / 100, impuestos: impuestos / 100, total: total / 100, diferencia };
}
