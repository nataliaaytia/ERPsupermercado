import { actualizarCompras } from '../../../estado/almacenCompras';
import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  RespuestaFacturacion,
  RespuestaFacturacionApi,
  ResultadoRespuestaFacturacion,
} from '../tipos';
import { consultarEnviosFactura } from './envioFacturacionApi';

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esRespuestaApi(valor: unknown): valor is RespuestaFacturacionApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idRespuesta === 'number' &&
    typeof valor.responseEventId === 'string' &&
    typeof valor.resultado === 'string' &&
    typeof valor.motivo === 'string' &&
    (typeof valor.codigoExternoFacturacion === 'string' ||
      valor.codigoExternoFacturacion === null) &&
    (typeof valor.fechaRespuestaExterna === 'string' ||
      valor.fechaRespuestaExterna === null) &&
    typeof valor.fechaRecepcionErp === 'string' &&
    typeof valor.idSolicitud === 'number' &&
    typeof valor.eventIdOriginal === 'string' &&
    typeof valor.correlationId === 'string' &&
    typeof valor.estadoSolicitud === 'string' &&
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.versionFactura === 'number' &&
    typeof valor.idOrden === 'number' &&
    typeof valor.razonSocialProveedor === 'string' &&
    (typeof valor.montoTotalFactura === 'number' ||
      valor.montoTotalFactura === null) &&
    (typeof valor.saldoPendienteFactura === 'number' ||
      valor.saldoPendienteFactura === null) &&
    typeof valor.estadoActualFactura === 'string' &&
    typeof valor.idempotente === 'boolean' &&
    typeof valor.mensaje === 'string'
  );
}

function validarFecha(valor: string | null, etiqueta: string): void {
  if (valor !== null && (!valor.trim() || !Number.isFinite(Date.parse(valor)))) {
    throw new Error(`La respuesta incluye una ${etiqueta} inválida.`);
  }
}

function validarRespuesta(
  entrada: unknown,
  idFacturaEsperado: number,
): RespuestaFacturacion {
  if (!registro(entrada)) {
    throw new Error('La respuesta de Facturación no tiene un formato válido.');
  }

  if (!esRespuestaApi(entrada)) {
    throw new Error('La respuesta de Facturación tiene campos inválidos.');
  }

  const respuesta = entrada;
  const resultado = respuesta.resultado.trim().toUpperCase();
  if (resultado !== 'ACEPTADA' && resultado !== 'RECHAZADA') {
    throw new Error(
      'La respuesta debe confirmar un resultado válido: ACEPTADA o RECHAZADA.',
    );
  }
  if (
    !Number.isSafeInteger(respuesta.idRespuesta) ||
    respuesta.idRespuesta <= 0 ||
    !Number.isSafeInteger(respuesta.idSolicitud) ||
    respuesta.idSolicitud <= 0 ||
    !Number.isSafeInteger(respuesta.idFactura) ||
    respuesta.idFactura !== idFacturaEsperado ||
    !Number.isSafeInteger(respuesta.versionFactura) ||
    respuesta.versionFactura <= 0 ||
    !Number.isSafeInteger(respuesta.idOrden) ||
    respuesta.idOrden <= 0
  ) {
    throw new Error(
      'La respuesta contiene identificadores que no corresponden a la factura consultada.',
    );
  }
  if (
    typeof respuesta.responseEventId !== 'string' ||
    !respuesta.responseEventId.trim() ||
    typeof respuesta.eventIdOriginal !== 'string' ||
    !respuesta.eventIdOriginal.trim() ||
    typeof respuesta.correlationId !== 'string' ||
    !respuesta.correlationId.trim() ||
    typeof respuesta.numeroFactura !== 'string' ||
    !respuesta.numeroFactura.trim() ||
    typeof respuesta.razonSocialProveedor !== 'string' ||
    !respuesta.razonSocialProveedor.trim() ||
    typeof respuesta.motivo !== 'string' ||
    !respuesta.motivo.trim() ||
    typeof respuesta.idempotente !== 'boolean'
  ) {
    throw new Error(
      'La respuesta de Facturación no incluye los datos obligatorios de trazabilidad y resultado.',
    );
  }
  if (
    typeof respuesta.fechaRecepcionErp !== 'string' ||
    !respuesta.fechaRecepcionErp.trim()
  ) {
    throw new Error('La respuesta no incluye una fecha de recepción en el ERP.');
  }
  validarFecha(respuesta.fechaRespuestaExterna, 'fecha de respuesta externa');
  validarFecha(respuesta.fechaRecepcionErp, 'fecha de recepción');

  const resultadoValido: ResultadoRespuestaFacturacion = resultado;
  const estadoEsperado =
    resultadoValido === 'ACEPTADA'
      ? 'ACEPTADA_FACTURACION'
      : 'RECHAZADA_FACTURACION';
  if (respuesta.estadoSolicitud !== estadoEsperado) {
    throw new Error(
      'El estado de la solicitud no coincide con el resultado de negocio recibido.',
    );
  }
  if (
    resultadoValido === 'RECHAZADA' &&
    !respuesta.motivo.trim()
  ) {
    throw new Error('El rechazo de Facturación debe incluir un motivo.');
  }

  return {
    ...respuesta,
    resultado: resultadoValido,
    fechaConsulta: new Date().toISOString(),
  };
}

function mismaRespuesta(
  primera: RespuestaFacturacion,
  segunda: RespuestaFacturacion,
): boolean {
  return (
    primera.idSolicitud === segunda.idSolicitud &&
    primera.idFactura === segunda.idFactura &&
    primera.versionFactura === segunda.versionFactura &&
    primera.responseEventId === segunda.responseEventId &&
    primera.eventIdOriginal === segunda.eventIdOriginal &&
    primera.correlationId === segunda.correlationId &&
    primera.resultado === segunda.resultado &&
    primera.motivo === segunda.motivo
  );
}

function validarDuplicados(
  respuestas: RespuestaFacturacion[],
): RespuestaFacturacion[] {
  const porEvento = new Map<string, RespuestaFacturacion>();
  const porSolicitud = new Map<number, RespuestaFacturacion>();

  for (const respuesta of respuestas) {
    const mismoEvento = porEvento.get(respuesta.responseEventId);
    if (mismoEvento) {
      if (!mismaRespuesta(mismoEvento, respuesta)) {
        throw new Error(
          'Llegaron resultados distintos para la misma respuesta.',
        );
      }
      continue;
    }

    const mismaSolicitud = porSolicitud.get(respuesta.idSolicitud);
    if (mismaSolicitud) {
      if (!mismaRespuesta(mismaSolicitud, respuesta)) {
        throw new Error(
          'La solicitud tiene más de una respuesta de negocio y requiere revisión.',
        );
      }
      continue;
    }

    porEvento.set(respuesta.responseEventId, respuesta);
    porSolicitud.set(respuesta.idSolicitud, respuesta);
  }

  return [...porSolicitud.values()];
}

function verificarCorrelacion(
  respuestas: RespuestaFacturacion[],
  solicitudes: Awaited<ReturnType<typeof consultarEnviosFactura>>,
): void {
  for (const respuesta of respuestas) {
    const coincidentes = solicitudes.filter(
      (solicitud) =>
        solicitud.idSolicitud === respuesta.idSolicitud &&
        solicitud.idFactura === respuesta.idFactura &&
        solicitud.versionFactura === respuesta.versionFactura &&
        solicitud.eventId === respuesta.eventIdOriginal &&
        solicitud.correlationId === respuesta.correlationId &&
        solicitud.estadoPublicacion === 'Publicada',
    );
    if (coincidentes.length !== 1) {
      throw new Error(
        'La respuesta no corresponde de forma única a una solicitud publicada de la factura.',
      );
    }
  }
}

export async function consultarRespuestasFactura(
  idFactura: number,
): Promise<RespuestaFacturacion[]> {
  const solicitudes = await consultarEnviosFactura(idFactura);
  const recibidas = await http.get<RespuestaFacturacionApi[]>(
    endpoints.facturacion.respuestasFactura(idFactura),
  );
  const respuestas = validarDuplicados(
    recibidas.map((respuesta) => validarRespuesta(respuesta, idFactura)),
  );
  verificarCorrelacion(respuestas, solicitudes);

  actualizarCompras((actual) => ({
    ...actual,
    respuestasFacturacion: [
      ...actual.respuestasFacturacion.filter(
        (respuesta) => respuesta.idFactura !== idFactura,
      ),
      ...respuestas,
    ],
  }));
  return respuestas;
}

/**
 * Entorno local: simula que el sistema de Facturación respondió por Pub/Sub.
 * Usa el endpoint de simulación del servidor, que procesa la respuesta con la
 * misma lógica que la suscripción real, y luego vuelve a consultar la factura.
 */
export async function simularRespuestaFacturacion(
  idFactura: number,
  correlationId: string,
  resultado: ResultadoRespuestaFacturacion,
  motivo: string,
): Promise<RespuestaFacturacion[]> {
  await http.post(endpoints.facturacion.simularRespuestaFacturacion, {
    correlationId,
    resultado,
    motivo,
  });
  return consultarRespuestasFactura(idFactura);
}
