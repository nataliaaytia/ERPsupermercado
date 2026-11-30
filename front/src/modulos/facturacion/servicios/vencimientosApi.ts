import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  ObligacionVencimientoApi,
  SolicitudProgramacionVencimiento,
  VencimientoFacturaApi,
} from '../tipos';

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function numeroFinito(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}

function fechaValida(valor: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

function esObligacion(valor: unknown): valor is ObligacionVencimientoApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.idOrden === 'number' &&
    typeof valor.idProveedor === 'number' &&
    (typeof valor.nitProveedor === 'string' || valor.nitProveedor === null) &&
    typeof valor.razonSocialProveedor === 'string' &&
    typeof valor.fechaEmision === 'string' &&
    (typeof valor.fechaVencimiento === 'string' ||
      valor.fechaVencimiento === null) &&
    (typeof valor.condicionPago === 'string' ||
      valor.condicionPago === null) &&
    (typeof valor.moneda === 'string' || valor.moneda === null) &&
    (numeroFinito(valor.montoTotal) || valor.montoTotal === null) &&
    numeroFinito(valor.saldoPendiente) &&
    typeof valor.estadoFactura === 'string' &&
    typeof valor.estadoVencimiento === 'string' &&
    (typeof valor.diasDiferencia === 'number' ||
      valor.diasDiferencia === null) &&
    typeof valor.prioridad === 'string'
  );
}

function validarObligacion(
  valor: unknown,
): ObligacionVencimientoApi {
  if (!esObligacion(valor)) {
    throw new Error('El backend devolvió una obligación con formato inválido.');
  }
  if (
    !Number.isSafeInteger(valor.idFactura) ||
    valor.idFactura <= 0 ||
    !Number.isSafeInteger(valor.idOrden) ||
    valor.idOrden <= 0 ||
    !Number.isSafeInteger(valor.idProveedor) ||
    valor.idProveedor <= 0 ||
    !valor.numeroFactura.trim() ||
    !valor.razonSocialProveedor.trim() ||
    valor.saldoPendiente < 0 ||
    (valor.montoTotal !== null && valor.montoTotal < 0) ||
    !valor.estadoFactura.trim() ||
    !valor.estadoVencimiento.trim() ||
    !valor.prioridad.trim() ||
    !fechaValida(valor.fechaEmision) ||
    (valor.fechaVencimiento !== null &&
      !fechaValida(valor.fechaVencimiento))
  ) {
    throw new Error(
      'El backend devolvió una obligación con identificadores, fechas o importes inválidos.',
    );
  }
  return valor;
}

function esRespuestaVencimiento(
  valor: unknown,
): valor is VencimientoFacturaApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idHistorial === 'number' &&
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.fechaEmision === 'string' &&
    typeof valor.condicionPago === 'string' &&
    typeof valor.fechaVencimiento === 'string' &&
    (valor.tipoProgramacion === 'CALCULADA' ||
      valor.tipoProgramacion === 'AUTORIZADA_MANUAL') &&
    (numeroFinito(valor.montoTotal) || valor.montoTotal === null) &&
    numeroFinito(valor.saldoPendiente) &&
    typeof valor.estadoFactura === 'string' &&
    typeof valor.motivo === 'string' &&
    typeof valor.usuarioResponsable === 'string' &&
    typeof valor.fechaCambio === 'string' &&
    typeof valor.mensaje === 'string'
  );
}

function validarRespuestaVencimiento(
  valor: unknown,
  idFacturaEsperado: number,
): VencimientoFacturaApi {
  if (!esRespuestaVencimiento(valor)) {
    throw new Error('El backend devolvió una respuesta de vencimiento inválida.');
  }
  if (
    !Number.isSafeInteger(valor.idHistorial) ||
    valor.idHistorial <= 0 ||
    valor.idFactura !== idFacturaEsperado ||
    !valor.numeroFactura.trim() ||
    !valor.condicionPago.trim() ||
    !valor.estadoFactura.trim() ||
    !valor.usuarioResponsable.trim() ||
    !valor.mensaje.trim() ||
    valor.saldoPendiente < 0 ||
    (valor.montoTotal !== null && valor.montoTotal < 0) ||
    !fechaValida(valor.fechaEmision) ||
    !fechaValida(valor.fechaVencimiento) ||
    valor.fechaVencimiento < valor.fechaEmision ||
    !Number.isFinite(Date.parse(valor.fechaCambio))
  ) {
    throw new Error(
      'La respuesta de vencimiento no coincide con la obligación o contiene datos inválidos.',
    );
  }
  return valor;
}

export async function consultarObligacionesConSaldo(): Promise<
  ObligacionVencimientoApi[]
> {
  const respuesta = await http.get<unknown>(endpoints.facturacion.vencimientos);
  if (
    !registro(respuesta) ||
    !Array.isArray(respuesta.obligaciones)
  ) {
    throw new Error('El backend devolvió un listado de vencimientos inválido.');
  }
  return respuesta.obligaciones.map(validarObligacion);
}

export async function programarVencimientoFactura(
  idFactura: number,
  solicitud: SolicitudProgramacionVencimiento,
): Promise<VencimientoFacturaApi> {
  if (!Number.isSafeInteger(idFactura) || idFactura <= 0) {
    throw new Error('Selecciona una obligación válida.');
  }
  const respuesta = await http.put<unknown>(
    endpoints.facturacion.programarVencimiento(idFactura),
    solicitud,
  );
  return validarRespuestaVencimiento(respuesta, idFactura);
}

export async function consultarHistorialVencimiento(
  idFactura: number,
): Promise<VencimientoFacturaApi[]> {
  const respuesta = await http.get<unknown>(
    endpoints.facturacion.historialVencimiento(idFactura),
  );
  if (!Array.isArray(respuesta)) {
    throw new Error('El backend devolvió un historial de vencimiento inválido.');
  }
  return respuesta
    .map((registro) => validarRespuestaVencimiento(registro, idFactura))
    .sort(
      (primero, segundo) =>
        Date.parse(segundo.fechaCambio) - Date.parse(primero.fechaCambio),
    );
}
