/**
 * SCRUM-682 · Ejecutar el matching de factura, orden y recepción (tres vías).
 *
 * Dado que una versión de factura está remitida y tiene orden y recepciones
 * aceptadas consultables, al ejecutar el matching se guarda un resultado
 * conforme u observado por versión, con las diferencias y referencias de cada
 * línea. Si falla la consulta de la orden o de las recepciones, no se registra
 * ningún resultado (nunca se declara conforme un fallo de consulta).
 */
import { actualizarCompras, obtenerCompras, type EstadoCompartido } from '../../../estado/almacenCompras';
import { catalogos } from '../../../config/catalogos';
import { cargadores } from '../../../servicios/sincronizacion';
import { sumarDias } from '../../../utilidades/fechas';
import { moneda, redondear } from '../../../utilidades/formato';
import type { Factura, LineaMatching, ResultadoMatching } from '../tipos';
import { conciliarConRecepciones } from './conciliacionRecepciones';
import { analizarDiferenciasPrecio } from './diferenciasPrecio';
import { analizarDiferenciasProducto } from './diferenciasProductoCantidad';
import { estadoReevaluacion, registrarEvaluacion } from './historialMatching';
import { registrarResultadoMatchingApi } from './facturasApi';

/** Estados de una versión ya remitida que admiten ejecutar el matching. */
const ESTADOS_REMITIDOS: Factura['estado'][] = ['Registrada', 'Con inconsistencias', 'Validada'];

export function esRemitida(factura: Factura): boolean {
  return ESTADOS_REMITIDOS.includes(factura.estado) && factura.remisionMatching?.version === (factura.version ?? 1);
}

/** Precio neto facturado por unidad (con el descuento de la línea aplicado). */
function precioNeto(detalle: Factura['detalles'][number]): number {
  return detalle.cantidad > 0 ? redondear(detalle.subtotal / detalle.cantidad) : detalle.precioUnitario;
}

/**
 * Compara la factura con la orden y las recepciones aceptadas ya consultadas.
 * Lanza un error si falta la orden: sin ella no hay con qué comparar.
 */
export function evaluarTresVias(compras: EstadoCompartido, factura: Factura): ResultadoMatching {
  const orden = compras.ordenes.find((item) => item.idOrden === factura.idOrden);
  if (!orden) throw new Error('No se encontró la orden de compra de la factura. No se registró ningún resultado.');

  const version = factura.version ?? 1;
  const cantidades = new Map(factura.detalles.map((detalle) => [detalle.idDetalleOrden, detalle.cantidad]));
  const conciliacion = conciliarConRecepciones(compras, orden.idOrden, cantidades, factura.idFactura);
  const precios = analizarDiferenciasPrecio(
    compras,
    orden.idOrden,
    factura.detalles.map((detalle) => ({ ...detalle, precioUnitario: precioNeto(detalle) })),
  );
  const productos = analizarDiferenciasProducto(compras, orden.idOrden, factura.detalles, factura.idFactura);

  const lineas: LineaMatching[] = factura.detalles.map((detalle, indice) => {
    const lineaOrden = orden.detalles.find((item) => item.idDetalle === detalle.idDetalleOrden);
    const conciliada = conciliacion?.lineas.find((item) => item.idDetalleOrden === detalle.idDetalleOrden);
    const precio = precios?.lineas.find((item) => item.idDetalleOrden === detalle.idDetalleOrden);
    const producto = productos?.lineas.find((item) => item.idDetalleOrden === detalle.idDetalleOrden);

    const diferencias: string[] = [];
    const referencias: string[] = [`Factura ${factura.numeroFactura} v${version}, línea ${indice + 1}`];

    if (lineaOrden) {
      referencias.push(`${orden.numero}: ${lineaOrden.cantidad} ordenadas`);
    }
    for (const recepcion of conciliada?.recepciones ?? []) {
      referencias.push(
        recepcion.validada
          ? `${recepcion.documento}: ${recepcion.cantidadAceptada} aceptadas` +
              (recepcion.asignadoEnEstaFactura > 0 ? `, ${recepcion.asignadoEnEstaFactura} en esta factura` : '')
          : `${recepcion.documento}: en inspección`,
      );
    }

    // Producto y cantidad (SCRUM-675): ajeno, no aceptado o excedente.
    for (const diferencia of producto?.diferencias ?? []) {
      diferencias.push(`${diferencia.tipo}: ${diferencia.unidades} ${diferencia.unidades === 1 ? 'unidad' : 'unidades'}.`);
      referencias.push(...diferencia.referencias);
    }

    // Precio (SCRUM-674): fuera de la tolerancia vigente o distinto si no hay tolerancia.
    if (precio?.estado === 'Excede la tolerancia') {
      diferencias.push(
        `Precio facturado ${moneda(precio.precioFacturado)} frente a ${moneda(precio.precioAcordado)} acordado ` +
          `(${precio.diferenciaUnitaria > 0 ? '+' : ''}${moneda(precio.diferenciaUnitaria)} por unidad).`,
      );
    }

    return {
      idDetalleOrden: detalle.idDetalleOrden,
      descripcion: detalle.descripcion,
      cantidadOrdenada: lineaOrden?.cantidad ?? 0,
      cantidadAceptada: conciliada?.totalAceptado ?? 0,
      cantidadFacturada: detalle.cantidad,
      precioOrden: precio?.precioAcordado ?? 0,
      precioFacturado: precioNeto(detalle),
      conforme: diferencias.length === 0,
      observacion: diferencias.join(' ') || 'Conforme',
      referencias: [...new Set(referencias)],
    };
  });

  const observaciones: string[] = [];
  if (orden.proveedorId !== undefined && orden.proveedorId !== factura.idProveedor) {
    observaciones.push(`El proveedor de la factura no corresponde al de ${orden.numero}.`);
  }
  if (lineas.length === 0) observaciones.push('La factura no tiene líneas para comparar.');

  const totalOrden = redondear(lineas.reduce((total, linea) => total + linea.cantidadFacturada * linea.precioOrden, 0));
  return {
    fecha: new Date().toISOString(),
    version,
    conforme: lineas.length > 0 && lineas.every((linea) => linea.conforme) && observaciones.length === 0,
    totalOrden,
    totalFacturado: factura.total,
    lineas,
    observaciones,
  };
}

/**
 * Ejecuta el matching: primero vuelve a consultar la orden y las recepciones en
 * sus servicios; si alguna consulta falla, no guarda nada y avisa del fallo.
 */
export async function ejecutarMatching(idFactura: number): Promise<ResultadoMatching> {
  const inicial = obtenerCompras().facturas.find((item) => item.idFactura === idFactura);
  if (!inicial) throw new Error('La factura ya no existe.');
  if (!esRemitida(inicial)) throw new Error('Primero remite esta versión de la factura a matching.');

  try {
    await cargadores.ordenes();
    await cargadores.recepcion();
  } catch {
    throw new Error(
      'No se pudo consultar la orden o las recepciones. No se registró ningún resultado: vuelve a intentarlo cuando el servicio responda.',
    );
  }

  // Evalúa con los datos recién consultados.
  const compras = obtenerCompras();
  const evaluada = compras.facturas.find((item) => item.idFactura === idFactura);
  if (!evaluada) throw new Error('La factura ya no existe.');
  if (!esRemitida(evaluada)) throw new Error('Primero remite esta versión de la factura a matching.');
  const resultado = evaluarTresVias(compras, evaluada);
  // Conserva el historial por versión (SCRUM-678); sin cambios no registra otro resultado.
  const historialMatching = registrarEvaluacion(compras, evaluada, resultado);
  const intento = historialMatching[historialMatching.length - 1];

  // El resultado se guarda en el servidor antes de mostrarse (lo usa el KPI-06).
  await registrarResultadoMatchingApi(idFactura, {
    versionFactura: intento.version,
    intento: intento.intento,
    conforme: resultado.conforme,
    totalOrden: resultado.totalOrden,
    totalFacturado: resultado.totalFacturado,
    observacion: [
      ...resultado.lineas.filter((linea) => !linea.conforme).map((linea) => `${linea.descripcion}: ${linea.observacion}`),
      ...resultado.observaciones,
    ].join(' '),
  });

  let guardado: ResultadoMatching | undefined;
  actualizarCompras((actual) => {
    const factura = actual.facturas.find((item) => item.idFactura === idFactura);
    if (!factura) throw new Error('La factura ya no existe.');
    const condicion = catalogos.condicionesPagoFactura.find((item) => item.codigo === factura.condicionPago);
    guardado = resultado;

    return {
      ...actual,
      facturas: actual.facturas.map((item) =>
        item.idFactura === idFactura
          ? {
              ...item,
              resultadoMatching: resultado,
              historialMatching,
              estado: resultado.conforme ? ('Validada' as const) : ('Con inconsistencias' as const),
              fechaVencimiento: resultado.conforme ? sumarDias(item.fechaEmision, condicion?.dias ?? 0) : undefined,
            }
          : item,
      ),
      mensaje: resultado.conforme
        ? `Matching conforme para la versión ${resultado.version}.`
        : `Matching observado para la versión ${resultado.version}: revisa las diferencias por línea.`,
      tipoMensaje: resultado.conforme ? 'exito' : 'neutro',
    };
  });

  if (!guardado) throw new Error('No se pudo registrar el resultado.');
  return guardado;
}

/** Indica si se puede ejecutar el matching ahora (y si es el primero o una repetición). */
export function estadoMatching(compras: EstadoCompartido, factura: Factura) {
  const reevaluacion = estadoReevaluacion(compras, factura);
  return {
    disponible: esRemitida(factura) && reevaluacion.motivo !== null,
    primero: reevaluacion.primera,
    motivo: reevaluacion.motivo,
  };
}
