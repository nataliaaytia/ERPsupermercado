/**
 * SCRUM-681 · Aprobar una factura con matching conforme.
 *
 * Dado que una factura tiene matching conforme vigente para su versión y el
 * usuario tiene permiso de aprobación, al confirmar la decisión se registra una
 * aprobación trazable para esa versión. Su referencia queda disponible en modo
 * lectura para Facturación.
 */
import type { EstadoCompartido } from '../../../estado/almacenCompras';
import { actualizarCompras, obtenerCompras } from '../../../estado/almacenCompras';
import { aprobarFacturaApi } from './facturasApi';
import type { AprobacionFactura, Factura } from '../tipos';
import { versionDevuelta } from './devolucionFactura';
import { estadoReevaluacion, historialDe } from './historialMatching';

/** Roles con permiso de aprobación. */
export const ROLES_APROBACION = ['Jefe de Compras', 'Administrador de Compras'];

export const COMENTARIO_MAXIMO = 300;

export function puedeAprobar(rol: string | undefined): boolean {
  return rol !== undefined && ROLES_APROBACION.includes(rol);
}

/**
 * Aprobación vigente: es de la versión actual y del último resultado de matching.
 * Si después se corrigió la factura o se repitió el matching, deja de estar vigente.
 */
export function aprobacionVigente(factura: Factura): AprobacionFactura | undefined {
  const version = factura.version ?? 1;
  const historial = historialDe(factura);
  const ultimoIntento = historial[historial.length - 1]?.intento;
  return factura.aprobaciones?.find(
    (aprobacion) => aprobacion.version === version && aprobacion.intentoMatching === ultimoIntento,
  );
}

export interface EstadoAprobacion {
  aprobable: boolean;
  /** Por qué no se puede aprobar (null si se puede). */
  motivo: string | null;
}

/** Comprueba que el matching conforme siga vigente para la versión actual. */
export function estadoAprobacion(compras: EstadoCompartido, factura: Factura): EstadoAprobacion {
  const no = (motivo: string) => ({ aprobable: false, motivo });
  if (aprobacionVigente(factura)) return no('Esta versión ya está aprobada.');
  if (versionDevuelta(factura)) return no('Esta versión fue devuelta para corrección.');
  if (factura.estado !== 'Validada') return no('Solo se aprueban facturas con matching conforme.');

  const historial = historialDe(factura);
  const ultima = historial[historial.length - 1];
  if (!ultima || !ultima.resultado.conforme) return no('El último matching no es conforme.');
  if (ultima.version !== (factura.version ?? 1)) return no('El matching conforme es de otra versión.');
  if (estadoReevaluacion(compras, factura).motivo) {
    return no('Cambiaron los datos desde el último matching: repítelo antes de aprobar.');
  }
  return { aprobable: true, motivo: null };
}

export async function aprobarFactura(
  idFactura: number,
  datos: { comentario?: string; usuario: string; rol: string },
): Promise<AprobacionFactura> {
  if (!puedeAprobar(datos.rol)) throw new Error('No tienes permiso para aprobar facturas.');
  const comentario = datos.comentario?.trim() || undefined;
  if (comentario && comentario.length > COMENTARIO_MAXIMO) {
    throw new Error(`El comentario no puede superar ${COMENTARIO_MAXIMO} caracteres.`);
  }

  const vigente = obtenerCompras().facturas.find((item) => item.idFactura === idFactura);
  if (!vigente) throw new Error('La factura ya no existe.');
  const previo = estadoAprobacion(obtenerCompras(), vigente);
  if (!previo.aprobable) throw new Error(previo.motivo ?? 'No se puede aprobar esta factura.');
  // El servidor registra la aprobación (la exige el envío a Facturación).
  await aprobarFacturaApi(idFactura, {
    versionEsperada: vigente.version ?? 1,
    motivo: comentario,
    responsable: `${datos.usuario} (${datos.rol})`,
  });

  let registrada: AprobacionFactura | undefined;

  actualizarCompras((actual) => {
    const factura = actual.facturas.find((item) => item.idFactura === idFactura);
    if (!factura) throw new Error('La factura ya no existe.');
    // Se revisa sobre el estado vigente: un segundo clic no registra otra aprobación.
    const estado = estadoAprobacion(actual, factura);
    if (!estado.aprobable) throw new Error(estado.motivo ?? 'No se puede aprobar esta factura.');

    const historial = historialDe(factura);
    const version = factura.version ?? 1;
    registrada = {
      referencia: `APR-FAC-${factura.idFactura}-V${version}`,
      version,
      intentoMatching: historial[historial.length - 1].intento,
      referenciaRemision: factura.remisionMatching?.referencia,
      total: factura.total,
      comentario,
      usuario: datos.usuario,
      rol: datos.rol,
      fecha: new Date().toISOString(),
    };
    const aprobacion = registrada;

    return {
      ...actual,
      facturas: actual.facturas.map((item) =>
        item.idFactura === idFactura ? { ...item, aprobaciones: [...(item.aprobaciones ?? []), aprobacion] } : item,
      ),
      mensaje: `Factura ${factura.numeroFactura} aprobada (versión ${version}). Referencia ${aprobacion.referencia}.`,
      tipoMensaje: 'exito',
    };
  });

  if (!registrada) throw new Error('No se pudo registrar la aprobación.');
  return registrada;
}
