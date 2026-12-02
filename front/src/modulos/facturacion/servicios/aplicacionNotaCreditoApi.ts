import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  AplicacionNotaCreditoApi,
  HistorialAjustesObligacionApi,
  NotaAjusteObligacionApi,
  SolicitudAplicacionNotaCredito,
} from '../tipos';
import { rolParaFacturacion } from './rolesFacturacion';

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function esNumeroFinito(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}

function esEstadoNota(valor: unknown): valor is NotaAjusteObligacionApi['estado'] {
  return (
    valor === 'PENDIENTE' ||
    valor === 'VALIDADA' ||
    valor === 'APLICADA' ||
    valor === 'ANULADA'
  );
}

function esNotaAjuste(valor: unknown): valor is NotaAjusteObligacionApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idNota === 'number' &&
    typeof valor.numeroNota === 'string' &&
    (typeof valor.idDevolucion === 'number' || valor.idDevolucion === null) &&
    typeof valor.fechaNota === 'string' &&
    typeof valor.motivo === 'string' &&
    esNumeroFinito(valor.monto) &&
    esEstadoNota(valor.estado) &&
    typeof valor.aplicadaEnSaldo === 'boolean'
  );
}

function esMovimiento(
  valor: unknown,
): valor is AplicacionNotaCreditoApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idMovimiento === 'number' &&
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.idNota === 'number' &&
    typeof valor.numeroNota === 'string' &&
    esNumeroFinito(valor.saldoAnterior) &&
    esNumeroFinito(valor.montoDescontado) &&
    esNumeroFinito(valor.saldoNuevo) &&
    typeof valor.estadoFactura === 'string' &&
    typeof valor.estadoNota === 'string' &&
    typeof valor.fechaAplicacion === 'string' &&
    typeof valor.idempotente === 'boolean' &&
    typeof valor.mensaje === 'string'
  );
}

function esHistorialAjustes(
  valor: unknown,
): valor is HistorialAjustesObligacionApi {
  if (!registro(valor)) return false;
  return (
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.idOrden === 'number' &&
    typeof valor.idProveedor === 'number' &&
    typeof valor.razonSocialProveedor === 'string' &&
    typeof valor.fechaEmision === 'string' &&
    (typeof valor.fechaVencimiento === 'string' ||
      valor.fechaVencimiento === null) &&
    typeof valor.moneda === 'string' &&
    typeof valor.estadoFactura === 'string' &&
    esNumeroFinito(valor.montoOriginalFactura) &&
    esNumeroFinito(valor.totalNotasAplicadas) &&
    esNumeroFinito(valor.totalNotasPendientesPorAplicar) &&
    (esNumeroFinito(valor.saldoResultante) ||
      valor.saldoResultante === null) &&
    typeof valor.permisoVerSaldo === 'boolean' &&
    typeof valor.rolConsultante === 'string' &&
    typeof valor.cantidadNotasTotal === 'number' &&
    typeof valor.cantidadMovimientosAplicados === 'number' &&
    Array.isArray(valor.notasCredito) &&
    valor.notasCredito.every(esNotaAjuste) &&
    Array.isArray(valor.movimientosFinancieros) &&
    valor.movimientosFinancieros.every(esMovimiento)
  );
}

function validarFecha(valor: string, etiqueta: string): void {
  if (!valor.trim() || !Number.isFinite(Date.parse(valor))) {
    throw new Error(`El historial incluye una ${etiqueta} inválida.`);
  }
}

function verificarImportesMovimiento(
  movimiento: AplicacionNotaCreditoApi,
): void {
  if (
    movimiento.saldoAnterior < 0 ||
    movimiento.montoDescontado <= 0 ||
    movimiento.saldoNuevo < 0 ||
    Math.abs(
      movimiento.saldoAnterior -
        movimiento.montoDescontado -
        movimiento.saldoNuevo,
    ) > 1e-8
  ) {
    throw new Error(
      'Facturación devolvió un movimiento con importes o saldo resultante inválidos.',
    );
  }
}

export function validarHistorialAjustes(
  entrada: unknown,
  idFacturaEsperado: number,
): HistorialAjustesObligacionApi {
  if (!esHistorialAjustes(entrada)) {
    throw new Error('Facturación devolvió un historial de ajustes inválido.');
  }
  if (
    !Number.isSafeInteger(entrada.idFactura) ||
    entrada.idFactura !== idFacturaEsperado ||
    !Number.isSafeInteger(entrada.idOrden) ||
    entrada.idOrden <= 0 ||
    !Number.isSafeInteger(entrada.idProveedor) ||
    entrada.idProveedor <= 0 ||
    !entrada.numeroFactura.trim() ||
    !entrada.razonSocialProveedor.trim() ||
    !entrada.moneda.trim() ||
    !entrada.estadoFactura.trim() ||
    !entrada.rolConsultante.trim() ||
    entrada.montoOriginalFactura < 0 ||
    entrada.totalNotasAplicadas < 0 ||
    entrada.totalNotasPendientesPorAplicar < 0 ||
    !Number.isSafeInteger(entrada.cantidadNotasTotal) ||
    !Number.isSafeInteger(entrada.cantidadMovimientosAplicados) ||
    entrada.cantidadNotasTotal !== entrada.notasCredito.length ||
    entrada.cantidadMovimientosAplicados !==
      entrada.movimientosFinancieros.length ||
    (entrada.permisoVerSaldo &&
      (entrada.saldoResultante === null || entrada.saldoResultante < 0))
  ) {
    throw new Error(
      'El historial no corresponde a una obligación válida o contiene saldos inconsistentes.',
    );
  }

  validarFecha(entrada.fechaEmision, 'fecha de emisión de la obligación');
  if (entrada.fechaVencimiento !== null) {
    validarFecha(entrada.fechaVencimiento, 'fecha de vencimiento');
  }

  const idsNotas = new Set<number>();
  for (const nota of entrada.notasCredito) {
    if (
      !Number.isSafeInteger(nota.idNota) ||
      nota.idNota <= 0 ||
      !nota.numeroNota.trim() ||
      nota.monto <= 0 ||
      nota.aplicadaEnSaldo !== (nota.estado === 'APLICADA')
    ) {
      throw new Error(
        'El historial contiene una nota inválida o con estado de aplicación inconsistente.',
      );
    }
    validarFecha(nota.fechaNota, 'fecha de la nota de crédito');
    if (idsNotas.has(nota.idNota)) {
      throw new Error('El historial contiene notas de crédito duplicadas.');
    }
    idsNotas.add(nota.idNota);
  }

  const idsMovimientos = new Set<number>();
  const notasConMovimiento = new Set<number>();
  for (const movimiento of entrada.movimientosFinancieros) {
    const notaMovimiento = entrada.notasCredito.find(
      (nota) => nota.idNota === movimiento.idNota,
    );
    if (
      !Number.isSafeInteger(movimiento.idMovimiento) ||
      movimiento.idMovimiento <= 0 ||
      movimiento.idFactura !== idFacturaEsperado ||
      !notaMovimiento ||
      notaMovimiento.estado !== 'APLICADA' ||
      !notaMovimiento.aplicadaEnSaldo ||
      movimiento.estadoNota !== 'APLICADA' ||
      movimiento.numeroFactura !== entrada.numeroFactura ||
      movimiento.numeroNota !== notaMovimiento.numeroNota ||
      Math.abs(movimiento.montoDescontado - notaMovimiento.monto) > 1e-8 ||
      idsMovimientos.has(movimiento.idMovimiento) ||
      notasConMovimiento.has(movimiento.idNota)
    ) {
      throw new Error(
        'El historial contiene un movimiento duplicado o no relacionado con la obligación.',
      );
    }
    validarFecha(movimiento.fechaAplicacion, 'fecha del movimiento');
    verificarImportesMovimiento(movimiento);
    idsMovimientos.add(movimiento.idMovimiento);
    notasConMovimiento.add(movimiento.idNota);
  }

  return entrada;
}

function validarRespuestaAplicacion(
  entrada: unknown,
  idFacturaEsperado: number,
  idNotaEsperado: number,
): AplicacionNotaCreditoApi {
  if (!esMovimiento(entrada)) {
    throw new Error('Facturación devolvió una confirmación de aplicación inválida.');
  }
  if (
    !Number.isSafeInteger(entrada.idMovimiento) ||
    entrada.idMovimiento <= 0 ||
    entrada.idFactura !== idFacturaEsperado ||
    entrada.idNota !== idNotaEsperado ||
    !entrada.numeroFactura.trim() ||
    !entrada.numeroNota.trim() ||
    entrada.estadoNota !== 'APLICADA' ||
    !entrada.estadoFactura.trim() ||
    !entrada.mensaje.trim()
  ) {
    throw new Error(
      'La confirmación recibida no corresponde a la nota seleccionada.',
    );
  }
  validarFecha(entrada.fechaAplicacion, 'fecha de aplicación');
  verificarImportesMovimiento(entrada);
  return entrada;
}

export async function consultarHistorialAjustesObligacion(
  idFactura: number,
  rolUsuario: string,
): Promise<HistorialAjustesObligacionApi> {
  if (!Number.isSafeInteger(idFactura) || idFactura <= 0) {
    throw new Error('Selecciona una obligación con identificador válido.');
  }
  if (!rolUsuario.trim()) {
    throw new Error(
      'No se pudo consultar el historial sin el rol de la sesión activa.',
    );
  }
  const respuesta = await http.get<unknown>(
    endpoints.facturacion.historialAjustesObligacion(idFactura),
    { 'X-Rol-Usuario': rolParaFacturacion(rolUsuario) },
  );
  return validarHistorialAjustes(respuesta, idFactura);
}

export async function aplicarNotaCreditoBackend(
  solicitud: SolicitudAplicacionNotaCredito,
  idFactura: number,
): Promise<AplicacionNotaCreditoApi> {
  if (
    !Number.isSafeInteger(solicitud.idNota) ||
    solicitud.idNota <= 0 ||
    !Number.isSafeInteger(idFactura) ||
    idFactura <= 0
  ) {
    throw new Error('La nota y la obligación deben tener identificadores válidos.');
  }

  const respuesta = await http.post<unknown>(
    endpoints.facturacion.aplicarNotaCredito,
    solicitud,
  );
  return validarRespuestaAplicacion(
    respuesta,
    idFactura,
    solicitud.idNota,
  );
}

export function confirmarAplicacionEnHistorial(
  aplicacion: AplicacionNotaCreditoApi,
  historial: HistorialAjustesObligacionApi,
): void {
  const nota = historial.notasCredito.find(
    (item) => item.idNota === aplicacion.idNota,
  );
  const movimiento = historial.movimientosFinancieros.find(
    (item) => item.idMovimiento === aplicacion.idMovimiento,
  );
  if (
    historial.idFactura !== aplicacion.idFactura ||
    !historial.permisoVerSaldo ||
    historial.saldoResultante === null ||
    historial.saldoResultante < 0 ||
    !nota ||
    nota.estado !== 'APLICADA' ||
    !nota.aplicadaEnSaldo ||
    nota.numeroNota !== aplicacion.numeroNota ||
    Math.abs(nota.monto - aplicacion.montoDescontado) > 1e-8 ||
    !movimiento ||
    movimiento.idNota !== aplicacion.idNota ||
    movimiento.idFactura !== aplicacion.idFactura ||
    Math.abs(movimiento.montoDescontado - aplicacion.montoDescontado) >
      1e-8 ||
    Math.abs(movimiento.saldoAnterior - aplicacion.saldoAnterior) > 1e-8 ||
    Math.abs(movimiento.saldoNuevo - aplicacion.saldoNuevo) > 1e-8
  ) {
    throw new Error(
      'La nota se aplicó, pero el historial todavía no muestra el movimiento y el saldo. Actualiza el historial antes de continuar.',
    );
  }
}
