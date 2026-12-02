import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  EstadoVencimientoApi,
  FiltroSeguimientoVencimientosApi,
  ObligacionVencimientoApi,
  ResumenVencimientosApi,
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

function esEstadoVencimiento(valor: unknown): valor is EstadoVencimientoApi {
  return (
    valor === 'VENCIDA' ||
    valor === 'PROXIMA' ||
    valor === 'EN_PLAZO' ||
    valor === 'SIN_PROGRAMAR'
  );
}

function esFiltroVencimiento(
  valor: unknown,
): valor is FiltroSeguimientoVencimientosApi['estadoVencimiento'] {
  return valor === 'TODOS' || esEstadoVencimiento(valor);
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
    esEstadoVencimiento(valor.estadoVencimiento) &&
    (typeof valor.diasDiferencia === 'number' ||
      valor.diasDiferencia === null) &&
    typeof valor.prioridad === 'string'
  );
}

function validarObligacion(
  valor: unknown,
): ObligacionVencimientoApi {
  if (!esObligacion(valor)) {
    throw new Error('Facturación devolvió una obligación con formato inválido.');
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
    valor.saldoPendiente <= 0 ||
    (valor.montoTotal !== null && valor.montoTotal < 0) ||
    !valor.estadoFactura.trim() ||
    ['ANULADA', 'SALDADA'].includes(valor.estadoFactura.trim().toUpperCase()) ||
    !valor.prioridad.trim() ||
    !fechaValida(valor.fechaEmision) ||
    (valor.fechaVencimiento !== null &&
      !fechaValida(valor.fechaVencimiento)) ||
    (valor.fechaVencimiento === null) !==
      (valor.estadoVencimiento === 'SIN_PROGRAMAR')
  ) {
    throw new Error(
      'Facturación devolvió una obligación con identificadores, fechas o importes inválidos.',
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
    throw new Error('Facturación devolvió una respuesta de vencimiento inválida.');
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

function validarObligaciones(
  valores: unknown[],
  estadoFiltro?: FiltroSeguimientoVencimientosApi['estadoVencimiento'],
): ObligacionVencimientoApi[] {
  const obligaciones = valores.map(validarObligacion);
  const ids = new Set<number>();
  for (const obligacion of obligaciones) {
    if (
      ids.has(obligacion.idFactura) ||
      (estadoFiltro !== undefined &&
        estadoFiltro !== 'TODOS' &&
        obligacion.estadoVencimiento !== estadoFiltro)
    ) {
      throw new Error(
        'Facturación devolvió obligaciones duplicadas o fuera del filtro solicitado.',
      );
    }
    ids.add(obligacion.idFactura);
  }
  return obligaciones;
}

function esResumenVencimientos(
  valor: unknown,
): valor is ResumenVencimientosApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.fechaCorte === 'string' &&
    typeof valor.diasProximo === 'number' &&
    esFiltroVencimiento(valor.filtroEstadoVencimiento) &&
    typeof valor.totalObligaciones === 'number' &&
    typeof valor.cantidadVencidas === 'number' &&
    typeof valor.cantidadProximas === 'number' &&
    typeof valor.cantidadEnPlazo === 'number' &&
    typeof valor.cantidadSinProgramar === 'number' &&
    numeroFinito(valor.montoTotalVencido) &&
    numeroFinito(valor.montoTotalProximo) &&
    numeroFinito(valor.montoTotalEnPlazo) &&
    numeroFinito(valor.saldoTotalPendiente) &&
    Array.isArray(valor.obligaciones)
  );
}

function enteroNoNegativo(valor: number): boolean {
  return Number.isSafeInteger(valor) && valor >= 0;
}

export async function consultarSeguimientoVencimientos(
  filtro: FiltroSeguimientoVencimientosApi,
): Promise<ResumenVencimientosApi> {
  if (
    !esFiltroVencimiento(filtro.estadoVencimiento) ||
    !fechaValida(filtro.fechaCorte) ||
    !Number.isSafeInteger(filtro.diasProximo) ||
    filtro.diasProximo < 0
  ) {
    throw new Error(
      'El filtro de vencimiento, fecha de corte o anticipación no es válido.',
    );
  }

  const parametros = new URLSearchParams({
    estadoVencimiento: filtro.estadoVencimiento,
    fechaCorte: filtro.fechaCorte,
    diasProximo: String(filtro.diasProximo),
  });
  const respuesta = await http.get<unknown>(
    `${endpoints.facturacion.seguimientoVencimientos}?${parametros.toString()}`,
  );
  if (!esResumenVencimientos(respuesta)) {
    throw new Error('Facturación devolvió un resumen de vencimientos inválido.');
  }

  if (
    !fechaValida(respuesta.fechaCorte) ||
    respuesta.fechaCorte !== filtro.fechaCorte ||
    respuesta.diasProximo !== filtro.diasProximo ||
    respuesta.filtroEstadoVencimiento !== filtro.estadoVencimiento ||
    !enteroNoNegativo(respuesta.totalObligaciones) ||
    respuesta.totalObligaciones !== respuesta.obligaciones.length ||
    !enteroNoNegativo(respuesta.cantidadVencidas) ||
    !enteroNoNegativo(respuesta.cantidadProximas) ||
    !enteroNoNegativo(respuesta.cantidadEnPlazo) ||
    !enteroNoNegativo(respuesta.cantidadSinProgramar) ||
    respuesta.montoTotalVencido < 0 ||
    respuesta.montoTotalProximo < 0 ||
    respuesta.montoTotalEnPlazo < 0 ||
    respuesta.saldoTotalPendiente < 0
  ) {
    throw new Error(
      'El resumen de vencimientos no coincide con los filtros o contiene importes inválidos.',
    );
  }

  return {
    ...respuesta,
    obligaciones: validarObligaciones(
      respuesta.obligaciones,
      filtro.estadoVencimiento,
    ),
  };
}

export async function consultarObligacionesConSaldo(): Promise<
  ObligacionVencimientoApi[]
> {
  const respuesta = await http.get<unknown>(endpoints.facturacion.vencimientos);
  if (
    !registro(respuesta) ||
    !Array.isArray(respuesta.obligaciones)
  ) {
    throw new Error('Facturación devolvió un listado de vencimientos inválido.');
  }
  return validarObligaciones(respuesta.obligaciones);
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
    throw new Error('Facturación devolvió un historial de vencimiento inválido.');
  }
  return respuesta
    .map((registro) => validarRespuestaVencimiento(registro, idFactura))
    .sort(
      (primero, segundo) =>
        Date.parse(segundo.fechaCambio) - Date.parse(primero.fechaCambio),
    );
}
