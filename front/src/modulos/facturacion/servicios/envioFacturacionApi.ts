import { actualizarCompras } from '../../../estado/almacenCompras';
import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  EnvioFacturacionResponse,
  EstadoPublicacionEnvioFacturacion,
  SolicitudEnvioFacturacion,
} from '../tipos';

function estadoPublicacion(
  estadoEnvio: string,
): Exclude<EstadoPublicacionEnvioFacturacion, 'Pendiente de envío'> {
  switch (estadoEnvio.trim().toUpperCase()) {
    case 'PENDIENTE_PUBLICACION':
      return 'Pendiente de publicación';
    case 'PUBLICADO':
    case 'ACEPTADA_FACTURACION':
    case 'RECHAZADA_FACTURACION':
      return 'Publicada';
    case 'ERROR_PUBLICACION':
      return 'Error de publicación';
    default:
      throw new Error(
        `El backend devolvió un estado de publicación no reconocido: ${estadoEnvio}.`,
      );
  }
}

function adaptarEnvio(
  respuesta: EnvioFacturacionResponse,
): SolicitudEnvioFacturacion {
  if (
    !Number.isSafeInteger(respuesta.idSolicitud) ||
    !Number.isSafeInteger(respuesta.idFactura) ||
    !Number.isSafeInteger(respuesta.versionFactura) ||
    !respuesta.eventId.trim() ||
    !respuesta.correlationId.trim()
  ) {
    throw new Error(
      'El backend devolvió una solicitud de envío incompleta o inválida.',
    );
  }

  return {
    ...respuesta,
    estadoPublicacion: estadoPublicacion(respuesta.estadoEnvio),
    fechaConsulta: new Date().toISOString(),
  };
}

function guardarEnviosFactura(
  idFactura: number,
  envios: SolicitudEnvioFacturacion[],
): void {
  actualizarCompras((actual) => ({
    ...actual,
    solicitudesEnvioFacturacion: [
      ...actual.solicitudesEnvioFacturacion.filter(
        (envio) => envio.idFactura !== idFactura,
      ),
      ...envios,
    ],
  }));
}

function guardarEnvio(envio: SolicitudEnvioFacturacion): void {
  actualizarCompras((actual) => ({
    ...actual,
    solicitudesEnvioFacturacion: [
      ...actual.solicitudesEnvioFacturacion.filter(
        (existente) =>
          existente.idFactura !== envio.idFactura ||
          existente.versionFactura !== envio.versionFactura,
      ),
      envio,
    ],
  }));
}

export async function consultarEnviosFactura(
  idFactura: number,
): Promise<SolicitudEnvioFacturacion[]> {
  const respuesta = await http.get<EnvioFacturacionResponse[]>(
    endpoints.facturacion.enviosFactura(idFactura),
  );
  const envios = respuesta.map(adaptarEnvio);
  guardarEnviosFactura(idFactura, envios);
  return envios;
}

export async function enviarFacturaAFacturacion(
  idFactura: number,
  usuarioSolicitante?: string,
): Promise<SolicitudEnvioFacturacion> {
  const respuesta = await http.post<EnvioFacturacionResponse>(
    endpoints.facturacion.enviarFactura(idFactura),
    usuarioSolicitante ? { usuarioSolicitante } : {},
  );
  const envio = adaptarEnvio(respuesta);
  guardarEnvio(envio);
  return envio;
}
