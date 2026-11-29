/**
 * Lógica de facturación y validación de tres vías (3-Way Matching):
 * factura comercial vs. orden de compra vs. recepción validada.
 */
import { actualizarCompras, obtenerCompras, siguienteId, type EstadoCompartido } from '../../../estado/almacenCompras';
import { catalogos } from '../../../config/catalogos';
import { fechaHoy, sumarDias } from '../../../utilidades/fechas';
import { redondear } from '../../../utilidades/formato';
import type { OrdenCompra } from '../../ordenesCompra/tipos';
import type { DatosRegistroFactura, DetalleFactura, Factura, LineaMatching, ResultadoMatching } from '../tipos';

/** Los borradores todavía no consumen cantidades aceptadas en recepción. */
const ESTADOS_ACTIVOS: Factura['estado'][] = ['Registrada', 'Validada', 'Con inconsistencias', 'Enviada a pagos'];

export interface LineaFacturable {
  idDetalleOrden: number;
  descripcion: string;
  cantidadOrdenada: number;
  cantidadAceptada: number;
  cantidadFacturada: number;
  cantidadPorFacturar: number;
  precioUnitario: number;
  precioLista: number;
  subtotalOrden: number;
}

/** Calcula los importes de una línea en centavos para que la vista y el guardado coincidan. */
export function calcularImportesLinea(cantidad: number, precio: number, descuento: number) {
  if (!Number.isSafeInteger(cantidad) || cantidad <= 0 || !Number.isFinite(precio) || precio <= 0 ||
      !Number.isFinite(descuento) || descuento < 0) return null;
  const precioCentavos = Math.round(precio * 100);
  const descuentoCentavos = Math.round(descuento * 100);
  const brutoCentavos = cantidad * precioCentavos;
  if (Math.abs(precio - precioCentavos / 100) > 1e-8 || Math.abs(descuento - descuentoCentavos / 100) > 1e-8 ||
      !Number.isSafeInteger(brutoCentavos) || !Number.isSafeInteger(descuentoCentavos) ||
      precioCentavos <= 0 || descuentoCentavos > brutoCentavos) return null;
  return { bruto: brutoCentavos / 100, descuento: descuentoCentavos / 100, subtotal: (brutoCentavos - descuentoCentavos) / 100 };
}

/** Importe neto de referencia proporcional a la cantidad de la factura. */
export function importeOrden(linea: LineaFacturable, cantidad: number): number {
  return linea.cantidadOrdenada > 0 && Number.isFinite(cantidad) && cantidad > 0
    ? redondear(linea.subtotalOrden * cantidad / linea.cantidadOrdenada) : 0;
}

/** Precio neto comparable con la orden, conservando el precio bruto de la factura. */
export function precioNetoFacturado(detalle: Pick<DetalleFactura, 'cantidad' | 'precioUnitario' | 'subtotal'>): number {
  return detalle.cantidad > 0 ? redondear(detalle.subtotal / detalle.cantidad) : detalle.precioUnitario;
}

/** Precio unitario efectivo de la orden (con el descuento de la oferta aplicado). */
export function precioUnitarioOrden(orden: OrdenCompra, idDetalle: number): number {
  const linea = orden.detalles.find((detalle) => detalle.idDetalle === idDetalle);
  return linea && linea.cantidad > 0 ? redondear(linea.subtotal / linea.cantidad) : 0;
}

function aceptadasPorLinea(compras: EstadoCompartido, idOrden: number): Map<number, number> {
  const totales = new Map<number, number>();
  for (const recepcion of compras.recepcionesValidadas) {
    if (recepcion.idOrden !== idOrden) continue;
    for (const detalle of recepcion.detalles) {
      totales.set(detalle.idDetalleOrden, (totales.get(detalle.idDetalleOrden) ?? 0) + detalle.cantidadAceptada);
    }
  }
  return totales;
}

function facturadasPorLinea(compras: EstadoCompartido, idOrden: number, excluirFactura?: number): Map<number, number> {
  const totales = new Map<number, number>();
  for (const factura of compras.facturas) {
    if (factura.idOrden !== idOrden || factura.idFactura === excluirFactura) continue;
    if (!ESTADOS_ACTIVOS.includes(factura.estado)) continue;
    for (const detalle of factura.detalles) {
      totales.set(detalle.idDetalleOrden, (totales.get(detalle.idDetalleOrden) ?? 0) + detalle.cantidad);
    }
  }
  return totales;
}

/** Líneas de una orden con cantidades recibidas y aceptadas pendientes de facturar. */
export function lineasFacturables(compras: EstadoCompartido, orden: OrdenCompra): LineaFacturable[] {
  const aceptadas = aceptadasPorLinea(compras, orden.idOrden);
  const facturadas = facturadasPorLinea(compras, orden.idOrden);
  return orden.detalles.map((detalle) => {
    const cantidadAceptada = aceptadas.get(detalle.idDetalle) ?? 0;
    const cantidadFacturada = facturadas.get(detalle.idDetalle) ?? 0;
    return {
      idDetalleOrden: detalle.idDetalle,
      descripcion: detalle.producto.descripcion,
      cantidadOrdenada: detalle.cantidad,
      cantidadAceptada,
      cantidadFacturada,
      cantidadPorFacturar: Math.max(0, cantidadAceptada - cantidadFacturada),
      precioUnitario: precioUnitarioOrden(orden, detalle.idDetalle),
      precioLista: detalle.precio,
      subtotalOrden: detalle.subtotal,
    };
  });
}

/** Proveedor de una orden: primero su referencia directa, luego su oferta de origen. */
export function proveedorDeOrden(compras: EstadoCompartido, orden: OrdenCompra) {
  const oferta = compras.ofertas.find((item) => item.idOferta === orden.idOfertaOrigen);
  if (orden.proveedorId && orden.proveedorId > 0) {
    return compras.proveedores.find((item) => item.idProveedor === orden.proveedorId)
      ?? (oferta?.proveedor.idProveedor === orden.proveedorId ? oferta.proveedor : undefined);
  }
  return oferta?.proveedor;
}

/** SCRUM-663: se puede capturar un borrador desde una orden confirmada. */
export function ordenesFacturables(compras: EstadoCompartido): OrdenCompra[] {
  return compras.ordenes.filter((orden) => {
    if (!proveedorDeOrden(compras, orden)) return false;
    if (orden.estado === 'Confirmada') return orden.detalles.length > 0;
    // Conserva el registro para órdenes cerradas con recepciones pendientes de facturar.
    return orden.estado === 'Cerrada' && lineasFacturables(compras, orden).some((linea) => linea.cantidadPorFacturar > 0);
  });
}

/** Normaliza la comparación sin alterar la numeración impresa por el proveedor. */
export function normalizarNumeroFactura(numero: string): string {
  return numero.trim().toUpperCase();
}

/** SCRUM-697: busca el documento original, independientemente de su orden o estado. */
export function buscarFacturaDuplicada(
  compras: Pick<EstadoCompartido, 'facturas'>,
  idProveedor: number,
  numeroFactura: string,
): Factura | undefined {
  const numero = normalizarNumeroFactura(numeroFactura);
  if (!numero) return undefined;
  return compras.facturas.find((factura) =>
    factura.idProveedor === idProveedor && normalizarNumeroFactura(factura.numeroFactura) === numero,
  );
}

function verificarFacturaDuplicada(compras: EstadoCompartido, idProveedor: number, numero: string): void {
  const original = buscarFacturaDuplicada(compras, idProveedor, numero);
  if (!original) return;
  const orden = compras.ordenes.find((item) => item.idOrden === original.idOrden);
  throw new Error(`La factura ${original.numeroFactura} de este proveedor ya fue registrada. Referencia #${original.idFactura} · ${orden?.numero ?? `Orden #${original.idOrden}`} · ${original.estado}.`);
}

export function registrarFactura(datos: DatosRegistroFactura): Factura {
  const compras = obtenerCompras();
  const orden = ordenesFacturables(compras).find((item) => item.idOrden === datos.idOrden);
  if (!orden) throw new Error('Selecciona una orden de compra confirmada o cerrada con saldo facturable.');

  const proveedor = proveedorDeOrden(compras, orden);
  if (!proveedor) throw new Error('No se encontró el proveedor de la orden.');

  const numero = datos.numeroFactura.trim();
  if (!/^[A-Za-z0-9-]{1,20}$/.test(numero) || !/[A-Za-z0-9]/.test(numero)) {
    throw new Error('El número de factura debe tener entre 1 y 20 letras, números o guiones.');
  }
  verificarFacturaDuplicada(compras, proveedor.idProveedor, numero);
  if (!datos.fechaEmision || datos.fechaEmision > fechaHoy()) {
    throw new Error('La fecha de emisión es obligatoria y no puede ser posterior a hoy.');
  }
  if (!catalogos.condicionesPagoFactura.some((item) => item.codigo === datos.condicionPago)) {
    throw new Error('Selecciona una condición de pago válida.');
  }
  if (datos.moneda !== undefined && datos.moneda !== 'BOB') {
    throw new Error('La moneda admitida es el boliviano.');
  }

  const totalDeclarado = datos.totalDeclarado?.trim() ? Number(datos.totalDeclarado) : undefined;
  if (totalDeclarado !== undefined && (!Number.isFinite(totalDeclarado) || totalDeclarado <= 0 || !Number.isSafeInteger(Math.round(totalDeclarado * 100)) || Math.abs(totalDeclarado - redondear(totalDeclarado)) > 1e-8)) {
    throw new Error('El total declarado debe ser un importe positivo con hasta dos decimales.');
  }

  const ids = new Set<number>();
  const detalles = datos.detalles
    .filter((detalle) => detalle.cantidad.trim() !== '')
    .map((detalle) => {
      const linea = orden.detalles.find((item) => item.idDetalle === detalle.idDetalleOrden);
      const cantidad = Number(detalle.cantidad);
      const precioUnitario = Number(detalle.precioUnitario);
      if (!linea) throw new Error('Una de las líneas no pertenece a la orden.');
      if (ids.has(linea.idDetalle)) throw new Error('Una línea de la orden está repetida.');
      ids.add(linea.idDetalle);
      if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw new Error(`Cantidad no válida para ${linea.producto.descripcion}.`);
      }
      const precioRedondeado = redondear(precioUnitario);
      if (!Number.isFinite(precioUnitario) || precioRedondeado <= 0) {
        throw new Error(`Precio no válido para ${linea.producto.descripcion}.`);
      }
      if (Math.abs(precioUnitario - precioRedondeado) > 1e-8) {
        throw new Error(`El precio de ${linea.producto.descripcion} admite hasta dos decimales.`);
      }
      const descuento = Number(detalle.descuento?.trim() || '0');
      const importes = calcularImportesLinea(cantidad, precioRedondeado, descuento);
      if (!importes) throw new Error(`Descuento o importe no válido para ${linea.producto.descripcion}.`);
      return {
        idDetalleOrden: linea.idDetalle,
        descripcion: linea.producto.descripcion,
        cantidad,
        precioUnitario: precioRedondeado,
        descuento: importes.descuento,
        subtotal: importes.subtotal,
      };
    });
  if (detalles.length === 0) throw new Error('Ingresa al menos una línea facturada.');

  // La conciliación se exige para la revisión, no para capturar un borrador.
  const factura: Factura = {
    idFactura: siguienteId(compras.facturas.map((item) => item.idFactura)),
    numeroFactura: numero,
    totalDeclarado: totalDeclarado === undefined ? undefined : redondear(totalDeclarado),
    idOrden: orden.idOrden,
    idProveedor: proveedor.idProveedor,
    razonSocialProveedor: proveedor.razonSocial,
    nitProveedor: proveedor.nitRuc,
    fechaEmision: datos.fechaEmision,
    fechaRegistro: fechaHoy(),
    condicionPago: datos.condicionPago,
    moneda: 'BOB',
    version: 1,
    detalles,
    subtotalBruto: redondear(detalles.reduce((total, detalle) => total + redondear(detalle.cantidad * detalle.precioUnitario), 0)),
    descuentoTotal: redondear(detalles.reduce((total, detalle) => total + (detalle.descuento ?? 0), 0)),
    total: redondear(detalles.reduce((total, detalle) => total + detalle.subtotal, 0)),
    estado: 'Borrador',
  };
  if (![factura.total, factura.subtotalBruto, factura.descuentoTotal].every((valor) => valor !== undefined && Number.isSafeInteger(Math.round(valor * 100))) || factura.total <= 0) throw new Error('El total debe ser positivo y estar dentro del rango admitido.');
  actualizarCompras((actual) => {
    // Repite la comprobación al guardar, sin depender de la alerta visual.
    verificarFacturaDuplicada(actual, proveedor.idProveedor, numero);
    return {
      ...actual,
      facturas: [...actual.facturas, factura],
      mensaje: `Factura ${factura.numeroFactura} guardada como borrador.`,
      tipoMensaje: 'exito',
    };
  });
  return factura;
}

/** Compara factura, orden y recepción línea por línea. */
export function calcularMatching(compras: EstadoCompartido, factura: Factura): ResultadoMatching {
  const orden = compras.ordenes.find((item) => item.idOrden === factura.idOrden);
  const tolerancia = catalogos.toleranciaMatchingPorcentaje / 100;
  const observaciones: string[] = [];

  if (!orden) {
    return {
      fecha: new Date().toISOString(),
      conforme: false,
      totalOrden: 0,
      totalFacturado: factura.total,
      lineas: [],
      observaciones: ['La orden de compra asociada no existe.'],
    };
  }

  const aceptadas = aceptadasPorLinea(compras, orden.idOrden);
  const facturadasAntes = facturadasPorLinea(compras, orden.idOrden, factura.idFactura);

  const lineas: LineaMatching[] = factura.detalles.map((detalle) => {
    const lineaOrden = orden.detalles.find((item) => item.idDetalle === detalle.idDetalleOrden);
    const precioOrden = precioUnitarioOrden(orden, detalle.idDetalleOrden);
    const disponible = (aceptadas.get(detalle.idDetalleOrden) ?? 0) - (facturadasAntes.get(detalle.idDetalleOrden) ?? 0);
    const problemas: string[] = [];

    if (!lineaOrden) problemas.push('No existe en la orden.');
    if (detalle.cantidad > disponible) {
      problemas.push(`Se facturan ${detalle.cantidad} pero solo hay ${Math.max(0, disponible)} aceptadas sin facturar.`);
    }
    if (Math.abs(precioNetoFacturado(detalle) - precioOrden) > precioOrden * tolerancia) {
      problemas.push(`Precio facturado distinto al de la orden (Bs ${precioOrden.toFixed(2)}).`);
    }

    return {
      idDetalleOrden: detalle.idDetalleOrden,
      descripcion: detalle.descripcion,
      cantidadOrdenada: lineaOrden?.cantidad ?? 0,
      cantidadAceptada: aceptadas.get(detalle.idDetalleOrden) ?? 0,
      cantidadFacturada: detalle.cantidad,
      precioOrden,
      precioFacturado: precioNetoFacturado(detalle),
      conforme: problemas.length === 0,
      observacion: problemas.join(' ') || 'Conforme',
    };
  });

  const totalOrden = redondear(lineas.reduce((total, linea) => total + linea.cantidadFacturada * linea.precioOrden, 0));
  if (lineas.some((linea) => !linea.conforme)) {
    observaciones.push('Hay diferencias de cantidad o precio. Solicita al proveedor una factura corregida o una nota de crédito.');
  }

  return {
    fecha: new Date().toISOString(),
    conforme: lineas.length > 0 && lineas.every((linea) => linea.conforme),
    totalOrden,
    totalFacturado: factura.total,
    lineas,
    observaciones,
  };
}

function cambiarFactura(idFactura: number, cambio: (factura: Factura, compras: EstadoCompartido) => Factura, mensaje: string) {
  actualizarCompras((actual) => ({
    ...actual,
    facturas: actual.facturas.map((factura) => (factura.idFactura === idFactura ? cambio(factura, actual) : factura)),
    mensaje,
    tipoMensaje: 'exito',
  }));
}

export function validarFactura(idFactura: number): void {
  cambiarFactura(
    idFactura,
    (factura, compras) => {
      if (factura.estado === 'Borrador') throw new Error('Primero debe remitirse el borrador a matching.');
      const resultado = calcularMatching(compras, factura);
      const condicion = catalogos.condicionesPagoFactura.find((item) => item.codigo === factura.condicionPago);
      return {
        ...factura,
        resultadoMatching: resultado,
        estado: resultado.conforme ? 'Validada' : 'Con inconsistencias',
        fechaVencimiento: resultado.conforme ? sumarDias(factura.fechaEmision, condicion?.dias ?? 0) : undefined,
      };
    },
    'Validación de tres vías ejecutada.',
  );
}

export function enviarAPagos(idFactura: number): void {
  cambiarFactura(
    idFactura,
    (factura) => {
      if (factura.estado !== 'Validada') throw new Error('Solo se envían a pagos facturas validadas.');
      return { ...factura, estado: 'Enviada a pagos', fechaEnvioPagos: fechaHoy() };
    },
    'Factura remitida a Gestión de Pagos y datos enviados a Contabilidad.',
  );
}

export function rechazarFactura(idFactura: number): void {
  cambiarFactura(
    idFactura,
    (factura) => ({ ...factura, estado: 'Rechazada' }),
    'Factura rechazada. Las cantidades quedan libres para registrar una factura con otro número.',
  );
}
