/**
 * SCRUM-675 · Diferencias de productos y cantidades.
 *
 * Dado que la orden y las recepciones validadas están disponibles, se evalúa
 * cada línea de la factura para identificar:
 *  - productos ajenos: líneas que no pertenecen a la orden de compra;
 *  - cantidades no aceptadas: unidades que llegaron pero se rechazaron en la
 *    inspección o siguen sin revisión final;
 *  - excedentes: unidades que superan lo recibido (y, si corresponde, lo ordenado).
 * Cada hallazgo lleva sus referencias por línea (orden, remitos e inspecciones).
 */
import type { EstadoCompartido } from '../../../estado/almacenCompras';
import type { Factura } from '../tipos';

/** Facturas que ya ocupan cantidades aceptadas (los borradores y las rechazadas no). */
const ESTADOS_QUE_CONSUMEN: Factura['estado'][] = ['Registrada', 'Validada', 'Con inconsistencias', 'Enviada a pagos'];

export type TipoDiferencia = 'Producto ajeno' | 'Cantidad no aceptada' | 'Excedente';

export interface DiferenciaLinea {
  tipo: TipoDiferencia;
  unidades: number;
  referencias: string[];
}

export interface LineaFacturaEvaluada {
  idDetalleOrden: number;
  descripcion: string;
  cantidad: number;
}

export interface LineaDiferenciasProducto {
  /** Posición de la línea en la factura (1, 2, 3...). */
  numeroLinea: number;
  idDetalleOrden: number;
  descripcion: string;
  cantidadFacturada: number;
  /** null si la línea no pertenece a la orden. */
  cantidadOrdenada: number | null;
  cantidadRecibida: number;
  cantidadAceptada: number;
  facturadoEnOtras: number;
  /** Aceptado que todavía no se facturó en otras facturas. */
  disponible: number;
  diferencias: DiferenciaLinea[];
}

export interface ResultadoDiferenciasProducto {
  numeroOrden: string;
  lineas: LineaDiferenciasProducto[];
  productosAjenos: number;
  unidadesNoAceptadas: number;
  unidadesExcedentes: number;
  conforme: boolean;
}

function sumarPorLinea(mapa: Map<number, number>, idDetalleOrden: number, cantidad: number) {
  mapa.set(idDetalleOrden, (mapa.get(idDetalleOrden) ?? 0) + cantidad);
}

/** Evalúa las líneas de una factura frente a la orden y sus recepciones. */
export function analizarDiferenciasProducto(
  compras: EstadoCompartido,
  idOrden: number,
  lineasFactura: readonly LineaFacturaEvaluada[],
  idFacturaExcluida?: number,
): ResultadoDiferenciasProducto | null {
  const orden = compras.ordenes.find((item) => item.idOrden === idOrden);
  if (!orden) return null;

  const registradas = compras.recepcionesRegistradas.filter((recepcion) => recepcion.idOrden === idOrden);
  const validadas = compras.recepcionesValidadas.filter((recepcion) => recepcion.idOrden === idOrden);
  const inspecciones = compras.inspeccionesCalidad.filter((inspeccion) => inspeccion.idOrden === idOrden);
  const discrepancias = compras.discrepancias.filter((discrepancia) => discrepancia.idOrden === idOrden);
  const idsValidadas = new Set(validadas.map((recepcion) => recepcion.idRecepcion));
  const documento = (idRecepcion: number) =>
    registradas.find((recepcion) => recepcion.idRecepcion === idRecepcion)?.documento ?? `Recepción #${idRecepcion}`;

  const aceptadas = new Map<number, number>();
  for (const recepcion of validadas) {
    for (const detalle of recepcion.detalles) sumarPorLinea(aceptadas, detalle.idDetalleOrden, detalle.cantidadAceptada);
  }

  const facturadoEnOtras = new Map<number, number>();
  for (const factura of compras.facturas) {
    if (factura.idOrden !== idOrden || factura.idFactura === idFacturaExcluida) continue;
    if (!ESTADOS_QUE_CONSUMEN.includes(factura.estado)) continue;
    for (const detalle of factura.detalles) sumarPorLinea(facturadoEnOtras, detalle.idDetalleOrden, detalle.cantidad);
  }

  const lineas = lineasFactura
    .filter((linea) => linea.cantidad > 0)
    .map((linea, indice): LineaDiferenciasProducto => {
      const numeroLinea = indice + 1;
      const detalleOrden = orden.detalles.find((item) => item.idDetalle === linea.idDetalleOrden);

      if (!detalleOrden) {
        return {
          numeroLinea,
          idDetalleOrden: linea.idDetalleOrden,
          descripcion: linea.descripcion,
          cantidadFacturada: linea.cantidad,
          cantidadOrdenada: null,
          cantidadRecibida: 0,
          cantidadAceptada: 0,
          facturadoEnOtras: 0,
          disponible: 0,
          diferencias: [
            {
              tipo: 'Producto ajeno',
              unidades: linea.cantidad,
              referencias: [`Línea ${numeroLinea} de la factura: el producto no figura en ${orden.numero}.`],
            },
          ],
        };
      }

      const id = detalleOrden.idDetalle;

      // Recibido por remito y lo que sigue sin revisión final.
      let cantidadRecibida = 0;
      const enInspeccion: { documento: string; unidades: number }[] = [];
      for (const recepcion of registradas) {
        const recibida = recepcion.detalles.find((item) => item.idDetalleOrden === id)?.cantidadRecibida ?? 0;
        if (recibida <= 0) continue;
        cantidadRecibida += recibida;
        if (!idsValidadas.has(recepcion.idRecepcion)) enInspeccion.push({ documento: recepcion.documento, unidades: recibida });
      }

      // Rechazos registrados en la inspección de calidad.
      const rechazos = inspecciones.flatMap((inspeccion) => {
        const detalle = inspeccion.detalles.find((item) => item.idDetalleOrden === id);
        return detalle && detalle.cantidadRechazada > 0
          ? [{ documento: documento(inspeccion.idRecepcion), unidades: detalle.cantidadRechazada, motivo: detalle.motivoRechazo }]
          : [];
      });

      const cantidadAceptada = aceptadas.get(id) ?? 0;
      const otras = facturadoEnOtras.get(id) ?? 0;
      const disponible = Math.max(0, cantidadAceptada - otras);
      const exceso = Math.max(0, linea.cantidad - disponible);

      const unidadesSinAceptar =
        rechazos.reduce((total, item) => total + item.unidades, 0) +
        enInspeccion.reduce((total, item) => total + item.unidades, 0);
      const noAceptadas = Math.min(exceso, unidadesSinAceptar);
      const excedentes = exceso - noAceptadas;

      const diferencias: DiferenciaLinea[] = [];

      if (noAceptadas > 0) {
        diferencias.push({
          tipo: 'Cantidad no aceptada',
          unidades: noAceptadas,
          referencias: [
            ...rechazos.map(
              (item) => `${item.documento}: ${item.unidades} rechazadas en inspección${item.motivo ? ` (${item.motivo})` : ''}.`,
            ),
            ...enInspeccion.map((item) => `${item.documento}: ${item.unidades} recibidas, todavía sin revisión final.`),
          ],
        });
      }

      if (excedentes > 0) {
        const referencias = [`Se recibieron ${cantidadRecibida} y se aceptaron ${cantidadAceptada} en total.`];
        if (otras > 0) referencias.push(`${otras} ya se facturaron en otras facturas de ${orden.numero}.`);
        const sobreOrden = otras + linea.cantidad - detalleOrden.cantidad;
        if (sobreOrden > 0) referencias.push(`Supera en ${sobreOrden} lo ordenado en ${orden.numero} (${detalleOrden.cantidad}).`);
        diferencias.push({ tipo: 'Excedente', unidades: excedentes, referencias });
      }

      // Si en la recepción llegó otro producto en lugar del ordenado, se señala en la línea.
      for (const discrepancia of discrepancias) {
        if (discrepancia.tipo !== 'producto' || discrepancia.idDetalleOrden !== id || exceso === 0) continue;
        const destino = diferencias[diferencias.length - 1];
        destino?.referencias.push(
          `${documento(discrepancia.idRecepcion)}: se recibió «${discrepancia.productoRecibido}» en lugar de este producto.`,
        );
      }

      return {
        numeroLinea,
        idDetalleOrden: id,
        descripcion: detalleOrden.producto.descripcion,
        cantidadFacturada: linea.cantidad,
        cantidadOrdenada: detalleOrden.cantidad,
        cantidadRecibida,
        cantidadAceptada,
        facturadoEnOtras: otras,
        disponible,
        diferencias,
      };
    });

  const sumar = (tipo: TipoDiferencia) =>
    lineas.reduce(
      (total, linea) =>
        total + linea.diferencias.filter((item) => item.tipo === tipo).reduce((suma, item) => suma + item.unidades, 0),
      0,
    );

  const productosAjenos = lineas.filter((linea) => linea.cantidadOrdenada === null).length;
  const unidadesNoAceptadas = sumar('Cantidad no aceptada');
  const unidadesExcedentes = sumar('Excedente');

  return {
    numeroOrden: orden.numero,
    lineas,
    productosAjenos,
    unidadesNoAceptadas,
    unidadesExcedentes,
    conforme: productosAjenos === 0 && unidadesNoAceptadas === 0 && unidadesExcedentes === 0,
  };
}
