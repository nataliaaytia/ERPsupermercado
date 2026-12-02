/**
 * SCRUM-680 · Devolver una factura observada para corrección.
 *
 * Dado que una factura tiene un resultado observado, cuando el jefe de compras
 * registra el motivo de devolución: se conserva la observación, la factura queda
 * disponible para corrección y esa versión ya no puede aprobarse.
 */
import { actualizarCompras, obtenerCompras } from '../../../estado/almacenCompras';
import { devolverFacturaApi } from './facturasApi';
import type { DevolucionFactura, Factura } from '../tipos';
import { historialDe } from './historialMatching';

/** Roles que pueden devolver facturas. */
export const ROLES_DEVOLUCION = ['Jefe de Compras', 'Administrador de Compras'];

export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;

export function puedeDevolver(rol: string | undefined): boolean {
  return rol !== undefined && ROLES_DEVOLUCION.includes(rol);
}

/** La factura tiene un resultado observado y todavía no se devolvió esa versión. */
export function esDevolvible(factura: Factura): boolean {
  return factura.estado === 'Con inconsistencias' && !versionDevuelta(factura);
}

/** Devolución registrada para la versión vigente, si la hay. */
export function versionDevuelta(factura: Factura): DevolucionFactura | undefined {
  const version = factura.version ?? 1;
  return factura.devoluciones?.find((devolucion) => devolucion.version === version);
}

/** Una versión devuelta no puede aprobarse ni enviarse a pagos. */
export function puedeAprobarse(factura: Factura): boolean {
  return !versionDevuelta(factura);
}

/**
 * Diferencias del último resultado observado, para elegir cuáles requieren atención.
 * Son las líneas con diferencias; si no hay ninguna, las observaciones generales.
 */
export function diferenciasObservadas(factura: Factura): string[] {
  const resultado = factura.resultadoMatching;
  if (!resultado) return [];
  const lineas = resultado.lineas
    .filter((linea) => !linea.conforme)
    .map((linea) => `${linea.descripcion}: ${linea.observacion}`);
  return lineas.length > 0 ? lineas : resultado.observaciones;
}

export async function devolverFactura(
  idFactura: number,
  datos: { motivo: string; diferencias: string[]; usuario: string; rol: string },
): Promise<void> {
  if (!puedeDevolver(datos.rol)) throw new Error('Solo el jefe de compras puede devolver facturas.');

  const motivo = datos.motivo.trim();
  if (motivo.length < MOTIVO_MINIMO) {
    throw new Error(`Escribe el motivo de la devolución (al menos ${MOTIVO_MINIMO} caracteres).`);
  }
  if (motivo.length > MOTIVO_MAXIMO) throw new Error(`El motivo no puede superar ${MOTIVO_MAXIMO} caracteres.`);
  if (datos.diferencias.length === 0) throw new Error('Marca al menos una diferencia que requiera atención.');

  const vigente = obtenerCompras().facturas.find((item) => item.idFactura === idFactura);
  if (!vigente || !esDevolvible(vigente)) throw new Error('Solo se devuelven facturas con un resultado observado.');
  // El servidor deja la factura editable; si falla, no se registra la devolución.
  await devolverFacturaApi(idFactura, {
    versionEsperada: vigente.version ?? 1,
    motivo,
    responsable: `${datos.usuario} (${datos.rol})`,
  });

  actualizarCompras((actual) => {
    const factura = actual.facturas.find((item) => item.idFactura === idFactura);
    if (!factura) throw new Error('La factura ya no existe.');
    // Se valida sobre el estado vigente: un segundo clic no registra otra devolución.
    if (!esDevolvible(factura)) throw new Error('Solo se devuelven facturas con un resultado observado.');

    const historial = historialDe(factura);
    const devolucion: DevolucionFactura = {
      version: factura.version ?? 1,
      motivo,
      diferencias: datos.diferencias,
      intentoMatching: historial[historial.length - 1]?.intento,
      usuario: datos.usuario,
      rol: datos.rol,
      fecha: new Date().toISOString(),
    };

    return {
      ...actual,
      facturas: actual.facturas.map((item) =>
        item.idFactura === idFactura
          ? {
              ...item,
              estado: 'Devuelta para corrección' as const,
              fechaVencimiento: undefined,
              devoluciones: [...(item.devoluciones ?? []), devolucion],
            }
          : item,
      ),
      mensaje: `Factura ${factura.numeroFactura} devuelta para corrección (versión ${devolucion.version}).`,
      tipoMensaje: 'exito',
    };
  });
}
