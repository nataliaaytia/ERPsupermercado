/**
 * SCRUM-678 · Repetir el matching después de una corrección.
 *
 * Dado que hay una versión corregida remitida a matching o cambió una recepción
 * validada, al ejecutar una nueva evaluación se registra un nuevo resultado con
 * la versión analizada y se conserva el historial. Un reintento sin cambios no
 * registra un resultado nuevo, así no se duplican asignaciones.
 */
import type { EstadoCompartido } from '../../../estado/almacenCompras';
import type { EvaluacionMatching, Factura, MotivoEvaluacionMatching, ResultadoMatching } from '../tipos';

/** Estados en los que se puede volver a evaluar (pagos y rechazos ya no cambian). */
const ESTADOS_EVALUABLES: Factura['estado'][] = ['Registrada', 'Validada', 'Con inconsistencias'];

/** Firma estable de las recepciones validadas de una orden: cambia si cambia lo aceptado. */
export function huellaRecepciones(compras: EstadoCompartido, idOrden: number): string {
  return compras.recepcionesValidadas
    .filter((recepcion) => recepcion.idOrden === idOrden)
    .flatMap((recepcion) =>
      recepcion.detalles.map((detalle) => `${recepcion.idRecepcion}:${detalle.idDetalleOrden}=${detalle.cantidadAceptada}`),
    )
    .sort()
    .join('|');
}

/** Historial de la factura, incluido el resultado previo a esta funcionalidad si lo hubiera. */
export function historialDe(factura: Factura): EvaluacionMatching[] {
  if (factura.historialMatching?.length) return factura.historialMatching;
  if (!factura.resultadoMatching) return [];
  return [
    {
      intento: 1,
      version: factura.version ?? 1,
      referenciaRemision: factura.remisionMatching?.referencia,
      motivo: 'Primera evaluación',
      huellaRecepciones: '',
      resultado: factura.resultadoMatching,
    },
  ];
}

export interface EstadoReevaluacion {
  /** true si la factura está en un estado que admite evaluar. */
  evaluable: boolean;
  /** true si nunca se evaluó. */
  primera: boolean;
  versionCambio: boolean;
  recepcionCambio: boolean;
  /** Motivo de la próxima evaluación, o null si no hay cambios desde la última. */
  motivo: MotivoEvaluacionMatching | null;
  ultima?: EvaluacionMatching;
}

/** Indica si corresponde una nueva evaluación y por qué. */
export function estadoReevaluacion(compras: EstadoCompartido, factura: Factura): EstadoReevaluacion {
  const historial = historialDe(factura);
  const ultima = historial[historial.length - 1];
  const evaluable = ESTADOS_EVALUABLES.includes(factura.estado);

  if (!ultima) {
    return { evaluable, primera: true, versionCambio: false, recepcionCambio: false, motivo: 'Primera evaluación' };
  }

  const versionCambio = ultima.version !== (factura.version ?? 1);
  // Los resultados anteriores a esta funcionalidad no guardaron la huella: no se comparan.
  const recepcionCambio =
    ultima.huellaRecepciones !== '' && ultima.huellaRecepciones !== huellaRecepciones(compras, factura.idOrden);

  let motivo: MotivoEvaluacionMatching | null = null;
  if (versionCambio && recepcionCambio) motivo = 'Versión corregida y cambio en recepción';
  else if (versionCambio) motivo = 'Versión corregida';
  else if (recepcionCambio) motivo = 'Cambio en recepción validada';

  return { evaluable, primera: false, versionCambio, recepcionCambio, motivo, ultima };
}

/**
 * Agrega un resultado al historial. Si no hubo cambios desde la última evaluación
 * lanza un error y el historial queda igual (el reintento no duplica nada).
 */
export function registrarEvaluacion(
  compras: EstadoCompartido,
  factura: Factura,
  resultado: ResultadoMatching,
): EvaluacionMatching[] {
  const estado = estadoReevaluacion(compras, factura);
  if (!estado.evaluable) throw new Error('La factura no está en un estado que permita evaluar el matching.');
  if (!estado.motivo) {
    throw new Error(
      `No hay cambios desde el intento ${estado.ultima?.intento} (versión ${estado.ultima?.version}). ` +
        'Se conserva el resultado vigente.',
    );
  }

  const historial = historialDe(factura);
  return [
    ...historial,
    {
      intento: historial.length + 1,
      version: factura.version ?? 1,
      referenciaRemision: factura.remisionMatching?.referencia,
      motivo: estado.motivo,
      huellaRecepciones: huellaRecepciones(compras, factura.idOrden),
      resultado,
    },
  ];
}
