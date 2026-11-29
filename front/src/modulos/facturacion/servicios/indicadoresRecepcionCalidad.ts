/**
 * SCRUM-677 · Dashboard de recepción y calidad (Dashboard 2 del informe de KPIs).
 *
 * KPI-04 · Recepciones conformes = líneas de recepción conformes / líneas conciliadas × 100.
 *   Una línea es conforme cuando lo aceptado coincide con lo entregado para la orden
 *   y no tiene discrepancias pendientes. Se clasifica como Faltante, Exceso,
 *   Producto no ordenado o Rechazo en inspección cuando no lo es.
 * KPI-05 · Productos aceptados = unidades aceptadas / unidades recibidas × 100.
 *   Se usa la cantidad aceptada de la recepción; no se vuelve a sumar la inspección.
 *
 * Unidad de análisis: cada línea de una recepción validada cuya fecha está en el periodo.
 * Las recepciones sin revisión final no entran al denominador y se informan aparte.
 */
import type { EstadoCompartido } from '../../../estado/almacenCompras';

export type Fuentes = Pick<
  EstadoCompartido,
  'ordenes' | 'ofertas' | 'proveedores' | 'recepcionesRegistradas' | 'recepcionesValidadas' | 'inspeccionesCalidad' | 'discrepancias'
>;

export interface PeriodoRecepcion {
  desde: string;
  hasta: string;
}

export type TipoNoConformidad = 'Faltante' | 'Exceso' | 'Producto no ordenado' | 'Rechazo en inspección';
export type Semaforo = 'verde' | 'amarillo' | 'rojo' | 'sin-datos';

export const TIPOS_NO_CONFORMIDAD: TipoNoConformidad[] = ['Faltante', 'Exceso', 'Producto no ordenado', 'Rechazo en inspección'];

/** Metas y rangos del informe de KPIs (Sprint 4). */
export const METAS = {
  kpi04: { meta: 95, amarillo: 85 },
  kpi05: { meta: 98, amarillo: 95 },
} as const;

export interface LineaRecepcionKpi {
  idRecepcion: number;
  documento: string;
  fecha: string;
  idOrden: number;
  numeroOrden: string;
  proveedor: string;
  producto: string;
  unidad: string;
  recibida: number;
  aceptada: number;
  rechazada: number;
  motivoRechazo?: string;
  resultadoInspeccion: 'Conforme' | 'Conforme parcial' | 'Rechazada' | 'Sin inspección';
  conforme: boolean;
  tipos: TipoNoConformidad[];
  observaciones: string[];
}

export interface ResumenAgrupado {
  clave: string;
  lineas: number;
  conformes: number;
  recibidas: number;
  aceptadas: number;
  porcentajeConformes: number | null;
  porcentajeAceptados: number | null;
}

export interface IndicadoresRecepcionCalidad {
  lineas: LineaRecepcionKpi[];
  recepcionesValidadas: number;
  /** Recepciones del periodo todavía sin revisión final (datos pendientes de validación). */
  recepcionesPendientes: { documento: string; fecha: string; numeroOrden: string }[];
  kpi04: { conformes: number; total: number; valor: number | null; semaforo: Semaforo };
  kpi05: { aceptadas: number; recibidas: number; valor: number | null; semaforo: Semaforo };
  porTipo: { tipo: TipoNoConformidad; lineas: number }[];
  porUnidad: ResumenAgrupado[];
  porProveedor: ResumenAgrupado[];
}

export function porcentaje(numerador: number, denominador: number): number | null {
  return denominador > 0 ? Math.round((numerador / denominador) * 1000) / 10 : null;
}

export function semaforo(valor: number | null, rango: { meta: number; amarillo: number }): Semaforo {
  if (valor === null) return 'sin-datos';
  if (valor >= rango.meta) return 'verde';
  if (valor >= rango.amarillo) return 'amarillo';
  return 'rojo';
}

function fechaValida(valor: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
  const fecha = new Date(`${valor}T00:00:00Z`);
  return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
}

export function periodoRecepcionValido(periodo: PeriodoRecepcion, hoy: string): boolean {
  return fechaValida(periodo.desde) && fechaValida(periodo.hasta) && periodo.desde <= periodo.hasta && periodo.hasta <= hoy;
}

function agrupar(lineas: LineaRecepcionKpi[], clave: (linea: LineaRecepcionKpi) => string): ResumenAgrupado[] {
  const grupos = new Map<string, ResumenAgrupado>();
  for (const linea of lineas) {
    const nombre = clave(linea);
    const grupo = grupos.get(nombre) ?? {
      clave: nombre,
      lineas: 0,
      conformes: 0,
      recibidas: 0,
      aceptadas: 0,
      porcentajeConformes: null,
      porcentajeAceptados: null,
    };
    grupo.lineas += 1;
    grupo.conformes += linea.conforme ? 1 : 0;
    grupo.recibidas += linea.recibida;
    grupo.aceptadas += linea.aceptada;
    grupos.set(nombre, grupo);
  }
  return [...grupos.values()]
    .map((grupo) => ({
      ...grupo,
      porcentajeConformes: porcentaje(grupo.conformes, grupo.lineas),
      porcentajeAceptados: porcentaje(grupo.aceptadas, grupo.recibidas),
    }))
    .sort((a, b) => (a.porcentajeAceptados ?? 101) - (b.porcentajeAceptados ?? 101) || a.clave.localeCompare(b.clave));
}

/** Calcula KPI-04 y KPI-05 con el detalle de inspecciones del periodo. */
export function calcularIndicadoresRecepcion(fuentes: Fuentes, periodo: PeriodoRecepcion): IndicadoresRecepcionCalidad {
  const enPeriodo = (fecha: string) => {
    const dia = fecha.slice(0, 10);
    return dia >= periodo.desde && dia <= periodo.hasta;
  };

  const unidadPorProducto = new Map<number, string>();
  for (const proveedor of fuentes.proveedores) {
    for (const producto of proveedor.catalogoProductos) {
      if (producto.unidadMedida) unidadPorProducto.set(producto.idProducto, producto.unidadMedida);
    }
  }

  const proveedorDeOrden = (idOrden: number): string => {
    const orden = fuentes.ordenes.find((item) => item.idOrden === idOrden);
    if (!orden) return 'Proveedor no identificado';
    const proveedor = fuentes.proveedores.find((item) => item.idProveedor === orden.proveedorId);
    const oferta = fuentes.ofertas.find((item) => item.idOferta === orden.idOfertaOrigen);
    return proveedor?.razonSocial ?? oferta?.proveedor.razonSocial ?? 'Proveedor no identificado';
  };

  const validadas = new Map(fuentes.recepcionesValidadas.map((recepcion) => [recepcion.idRecepcion, recepcion]));

  // Recibido acumulado por línea de orden, en orden de llegada, para detectar excesos.
  const porLlegada = [...fuentes.recepcionesRegistradas].sort(
    (a, b) => a.fecha.localeCompare(b.fecha) || a.idRecepcion - b.idRecepcion,
  );
  const acumuladoAntes = new Map<string, number>();
  const acumulado = new Map<string, number>();
  for (const recepcion of porLlegada) {
    for (const detalle of recepcion.detalles) {
      const clave = `${recepcion.idOrden}:${detalle.idDetalleOrden}`;
      acumuladoAntes.set(`${recepcion.idRecepcion}:${clave}`, acumulado.get(clave) ?? 0);
      acumulado.set(clave, (acumulado.get(clave) ?? 0) + detalle.cantidadRecibida);
    }
  }

  const delPeriodo = fuentes.recepcionesRegistradas.filter((recepcion) => enPeriodo(recepcion.fecha));
  const recepcionesPendientes = delPeriodo
    .filter((recepcion) => !validadas.has(recepcion.idRecepcion))
    .map((recepcion) => ({
      documento: recepcion.documento,
      fecha: recepcion.fecha,
      numeroOrden: fuentes.ordenes.find((orden) => orden.idOrden === recepcion.idOrden)?.numero ?? `Orden #${recepcion.idOrden}`,
    }));

  const lineas: LineaRecepcionKpi[] = delPeriodo
    .filter((recepcion) => validadas.has(recepcion.idRecepcion))
    .flatMap((recepcion) => {
      const validada = validadas.get(recepcion.idRecepcion);
      const orden = fuentes.ordenes.find((item) => item.idOrden === recepcion.idOrden);
      const inspeccion = fuentes.inspeccionesCalidad.find((item) => item.idRecepcion === recepcion.idRecepcion);

      return recepcion.detalles
        .filter((detalle) => detalle.cantidadRecibida > 0)
        .map((detalle): LineaRecepcionKpi => {
          const lineaOrden = orden?.detalles.find((item) => item.idDetalle === detalle.idDetalleOrden);
          const aceptada =
            validada?.detalles.find((item) => item.idDetalleOrden === detalle.idDetalleOrden)?.cantidadAceptada ?? 0;
          const recibida = detalle.cantidadRecibida;
          const rechazada = Math.max(0, recibida - aceptada);
          const lineaInspeccion = inspeccion?.detalles.find((item) => item.idDetalleOrden === detalle.idDetalleOrden);
          const tipos = new Set<TipoNoConformidad>();
          const observaciones: string[] = [];

          if (!lineaOrden) {
            tipos.add('Producto no ordenado');
            observaciones.push(`El producto no figura en ${orden?.numero ?? 'la orden'}.`);
          } else {
            const antes = acumuladoAntes.get(`${recepcion.idRecepcion}:${recepcion.idOrden}:${detalle.idDetalleOrden}`) ?? 0;
            const exceso = Math.min(recibida, antes + recibida - lineaOrden.cantidad);
            if (exceso > 0) {
              tipos.add('Exceso');
              observaciones.push(`Supera en ${exceso} lo ordenado (${lineaOrden.cantidad}).`);
            }
          }

          if (rechazada > 0) {
            tipos.add('Rechazo en inspección');
            observaciones.push(
              `${rechazada} sin aceptar${lineaInspeccion?.motivoRechazo ? `: ${lineaInspeccion.motivoRechazo}` : ''}.`,
            );
          }

          // Discrepancias registradas en Recepción que siguen pendientes de resolución.
          for (const discrepancia of fuentes.discrepancias) {
            if (discrepancia.idRecepcion !== recepcion.idRecepcion || discrepancia.idDetalleOrden !== detalle.idDetalleOrden) {
              continue;
            }
            const pendiente = !discrepancia.estado || discrepancia.estado.toUpperCase().includes('PENDIENTE');
            if (!pendiente) continue;
            if (discrepancia.tipo === 'producto') {
              tipos.add('Producto no ordenado');
              observaciones.push(`Discrepancia pendiente: se recibió «${discrepancia.productoRecibido}».`);
            } else {
              tipos.add(discrepancia.sentido === 'exceso' ? 'Exceso' : 'Faltante');
              observaciones.push(`Discrepancia pendiente de ${discrepancia.cantidadDiscrepante} unidades.`);
            }
          }

          const resultadoInspeccion: LineaRecepcionKpi['resultadoInspeccion'] = !lineaInspeccion && !inspeccion
            ? 'Sin inspección'
            : aceptada === 0
              ? 'Rechazada'
              : rechazada > 0
                ? 'Conforme parcial'
                : 'Conforme';

          return {
            idRecepcion: recepcion.idRecepcion,
            documento: recepcion.documento,
            fecha: recepcion.fecha,
            idOrden: recepcion.idOrden,
            numeroOrden: orden?.numero ?? `Orden #${recepcion.idOrden}`,
            proveedor: proveedorDeOrden(recepcion.idOrden),
            producto: lineaOrden?.producto.descripcion ?? `Producto de la línea ${detalle.idDetalleOrden}`,
            unidad: (lineaOrden && unidadPorProducto.get(lineaOrden.producto.idProducto)) || 'Unidad',
            recibida,
            aceptada,
            rechazada,
            motivoRechazo: lineaInspeccion?.motivoRechazo,
            resultadoInspeccion,
            conforme: tipos.size === 0,
            tipos: TIPOS_NO_CONFORMIDAD.filter((tipo) => tipos.has(tipo)),
            observaciones,
          };
        });
    })
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.documento.localeCompare(b.documento));

  const conformes = lineas.filter((linea) => linea.conforme).length;
  const recibidas = lineas.reduce((total, linea) => total + linea.recibida, 0);
  const aceptadas = lineas.reduce((total, linea) => total + linea.aceptada, 0);
  const valor04 = porcentaje(conformes, lineas.length);
  const valor05 = porcentaje(aceptadas, recibidas);

  return {
    lineas,
    recepcionesValidadas: new Set(lineas.map((linea) => linea.idRecepcion)).size,
    recepcionesPendientes,
    kpi04: { conformes, total: lineas.length, valor: valor04, semaforo: semaforo(valor04, METAS.kpi04) },
    kpi05: { aceptadas, recibidas, valor: valor05, semaforo: semaforo(valor05, METAS.kpi05) },
    porTipo: TIPOS_NO_CONFORMIDAD.map((tipo) => ({ tipo, lineas: lineas.filter((linea) => linea.tipos.includes(tipo)).length })),
    porUnidad: agrupar(lineas, (linea) => linea.unidad),
    porProveedor: agrupar(lineas, (linea) => linea.proveedor),
  };
}
