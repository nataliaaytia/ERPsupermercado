export type EstadoFactura =
  | 'Borrador'
  | 'Devuelta para corrección'
  | 'Registrada'
  | 'Validada'
  | 'Con inconsistencias'
  | 'Enviada a pagos'
  | 'Rechazada';

export interface DetalleFactura {
  idDetalleOrden: number;
  descripcion: string;
  cantidad: number;
  precioUnitario: number;
  /** Importe de descuento aplicado a toda la línea, en Bs. */
  descuento?: number;
  /** Impuesto adicional no incluido en el precio, en Bs. */
  impuestoAdicional?: number;
  subtotal: number;
}

/** Comparación de una línea: orden de compra vs. recepción vs. factura. */
export interface LineaMatching {
  idDetalleOrden: number;
  descripcion: string;
  cantidadOrdenada: number;
  cantidadAceptada: number;
  cantidadFacturada: number;
  precioOrden: number;
  precioFacturado: number;
  conforme: boolean;
  observacion: string;
  /** SCRUM-682: referencias de la línea (orden, remitos, inspecciones). */
  referencias?: string[];
}

export interface ResultadoMatching {
  fecha: string;
  conforme: boolean;
  totalOrden: number;
  totalFacturado: number;
  lineas: LineaMatching[];
  observaciones: string[];
  /** SCRUM-682: versión de la factura evaluada. */
  version?: number;
}

/** SCRUM-678: motivo por el que se ejecutó una evaluación de matching. */
export type MotivoEvaluacionMatching =
  | 'Primera evaluación'
  | 'Versión corregida'
  | 'Cambio en recepción validada'
  | 'Versión corregida y cambio en recepción';

/** SCRUM-678: un resultado de matching conservado en el historial. */
export interface EvaluacionMatching {
  intento: number;
  /** Versión de la factura que se analizó. */
  version: number;
  referenciaRemision?: string;
  motivo: MotivoEvaluacionMatching;
  /** Huella de las recepciones validadas usadas en la evaluación. */
  huellaRecepciones: string;
  resultado: ResultadoMatching;
}

/** SCRUM-680: devolución de una versión observada para su corrección. */
export interface DevolucionFactura {
  /** Versión devuelta: no puede aprobarse. */
  version: number;
  motivo: string;
  /** Diferencias del resultado observado que requieren atención. */
  diferencias: string[];
  /** Intento de matching en el que se basó la devolución. */
  intentoMatching?: number;
  usuario: string;
  rol: string;
  fecha: string;
}

/** SCRUM-681: aprobación trazable de una versión con matching conforme. */
export interface AprobacionFactura {
  /** Referencia de solo lectura para Facturación. */
  referencia: string;
  version: number;
  /** Intento de matching conforme en el que se basó la aprobación. */
  intentoMatching: number;
  referenciaRemision?: string;
  total: number;
  comentario?: string;
  usuario: string;
  rol: string;
  fecha: string;
}

/** Constancia local de remisión de una versión concreta. */
export interface RemisionMatching {
  referencia: string;
  version: number;
  idOrden: number;
  numeroOrden: string;
  fecha: string;
}

export interface Factura {
  idFactura: number;
  numeroFactura: string;
  idOrden: number;
  idProveedor: number;
  razonSocialProveedor: string;
  nitProveedor: string;
  fechaEmision: string;
  fechaRegistro: string;
  condicionPago: string;
  // Opcionales para mantener compatibilidad con las facturas locales anteriores.
  moneda?: 'BOB';
  version?: number;
  fechaVersion?: string;
  historialVersiones?: VersionFactura[];
  detalles: DetalleFactura[];
  subtotalBruto?: number;
  descuentoTotal?: number;
  impuestoTotal?: number;
  totalDeclarado?: number;
  total: number;
  estado: EstadoFactura;
  remisionMatching?: RemisionMatching;
  resultadoMatching?: ResultadoMatching;
  /** SCRUM-678: todas las evaluaciones de matching, de la más antigua a la más reciente. */
  historialMatching?: EvaluacionMatching[];
  /** SCRUM-680: devoluciones para corrección, de la más antigua a la más reciente. */
  devoluciones?: DevolucionFactura[];
  /** SCRUM-681: aprobaciones registradas, de la más antigua a la más reciente. */
  aprobaciones?: AprobacionFactura[];
  fechaVencimiento?: string;
  fechaEnvioPagos?: string;
}

/** Copia de una versión anterior, sin historial anidado. */
export type VersionFactura = Omit<Factura, 'historialVersiones'>;

export interface DatosRegistroFactura {
  numeroFactura: string;
  totalDeclarado?: string;
  idOrden: number;
  fechaEmision: string;
  condicionPago: string;
  moneda?: 'BOB';
  detalles: {
    idDetalleOrden: number;
    cantidad: string;
    precioUnitario: string;
    descuento?: string;
    impuestoAdicional?: string;
  }[];
}

export type EstadoNotaCredito = 'Pendiente de aplicación';

export interface NotaCredito {
  idNotaCredito: number;
  numeroNota: string;
  idProveedor: number;
  idFactura: number;
  idDevolucion?: string;
  fechaEmision: string;
  importe: number;
  motivo?: string;
  estado: EstadoNotaCredito;
  fechaRegistro: string;
}

export type EstadoNotaCreditoBackend =
  | 'PENDIENTE'
  | 'VALIDADA'
  | 'APLICADA'
  | 'ANULADA';

export interface NotaAjusteObligacionApi {
  idNota: number;
  numeroNota: string;
  idDevolucion: number | null;
  fechaNota: string;
  motivo: string;
  monto: number;
  estado: EstadoNotaCreditoBackend;
  aplicadaEnSaldo: boolean;
}

export interface AplicacionNotaCreditoApi {
  idMovimiento: number;
  idFactura: number;
  numeroFactura: string;
  idNota: number;
  numeroNota: string;
  saldoAnterior: number;
  montoDescontado: number;
  saldoNuevo: number;
  estadoFactura: string;
  estadoNota: string;
  fechaAplicacion: string;
  idempotente: boolean;
  mensaje: string;
}

export interface HistorialAjustesObligacionApi {
  idFactura: number;
  numeroFactura: string;
  idOrden: number;
  idProveedor: number;
  razonSocialProveedor: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  moneda: string;
  estadoFactura: string;
  montoOriginalFactura: number;
  totalNotasAplicadas: number;
  totalNotasPendientesPorAplicar: number;
  saldoResultante: number | null;
  permisoVerSaldo: boolean;
  rolConsultante: string;
  cantidadNotasTotal: number;
  cantidadMovimientosAplicados: number;
  notasCredito: NotaAjusteObligacionApi[];
  movimientosFinancieros: AplicacionNotaCreditoApi[];
}

export interface SolicitudAplicacionNotaCredito {
  idNota: number;
  usuarioResponsable?: string;
  observacion?: string;
}

export type EstadoVencimientoApi =
  | 'VENCIDA'
  | 'PROXIMA'
  | 'EN_PLAZO'
  | 'SIN_PROGRAMAR';

export type FiltroEstadoVencimientoApi =
  | 'TODOS'
  | EstadoVencimientoApi;

export type TipoProgramacionVencimiento =
  | 'CALCULADA'
  | 'AUTORIZADA_MANUAL';

export interface ObligacionVencimientoApi {
  idFactura: number;
  numeroFactura: string;
  idOrden: number;
  idProveedor: number;
  nitProveedor: string | null;
  razonSocialProveedor: string;
  fechaEmision: string;
  fechaVencimiento: string | null;
  condicionPago: string | null;
  moneda: string | null;
  montoTotal: number | null;
  saldoPendiente: number;
  estadoFactura: string;
  estadoVencimiento: EstadoVencimientoApi;
  diasDiferencia: number | null;
  prioridad: string;
}

export interface ResumenVencimientosApi {
  fechaCorte: string;
  diasProximo: number;
  filtroEstadoVencimiento: FiltroEstadoVencimientoApi;
  totalObligaciones: number;
  cantidadVencidas: number;
  cantidadProximas: number;
  cantidadEnPlazo: number;
  cantidadSinProgramar: number;
  montoTotalVencido: number;
  montoTotalProximo: number;
  montoTotalEnPlazo: number;
  saldoTotalPendiente: number;
  obligaciones: ObligacionVencimientoApi[];
}

export interface FiltroSeguimientoVencimientosApi {
  estadoVencimiento: FiltroEstadoVencimientoApi;
  fechaCorte: string;
  diasProximo: number;
}

export interface SolicitudProgramacionVencimiento {
  condicionPago: string;
  fechaVencimientoManual?: string;
  usuarioResponsable: string;
  motivo?: string;
}

export interface VencimientoFacturaApi {
  idHistorial: number;
  idFactura: number;
  numeroFactura: string;
  fechaEmision: string;
  condicionPago: string;
  fechaVencimiento: string;
  tipoProgramacion: TipoProgramacionVencimiento;
  montoTotal: number | null;
  saldoPendiente: number;
  estadoFactura: string;
  motivo: string;
  usuarioResponsable: string;
  fechaCambio: string;
  mensaje: string;
}

export interface DatosRegistroNotaCredito {
  numeroNota: string;
  idProveedor: number;
  idFactura: number;
  idDevolucion?: string;
  fechaEmision: string;
  importe: string;
  motivo?: string;
}

export type EstadoPublicacionEnvioFacturacion =
  | 'Pendiente de envío'
  | 'Pendiente de publicación'
  | 'Publicada'
  | 'Error de publicación';

export type EstadoEnvioFacturacionBackend =
  | 'PENDIENTE_PUBLICACION'
  | 'PUBLICADO'
  | 'ERROR_PUBLICACION'
  | 'ACEPTADA_FACTURACION'
  | 'RECHAZADA_FACTURACION';

export interface EnvioFacturacionResponse {
  idSolicitud: number;
  idFactura: number;
  numeroFactura: string;
  versionFactura: number;
  eventId: string;
  correlationId: string;
  topicoDestino: string;
  estadoEnvio: EstadoEnvioFacturacionBackend;
  messageIdPubSub: string | null;
  intentos: number;
  fechaCreacion: string;
  fechaPublicacion: string | null;
  reintentoIdempotente: boolean;
  mensaje: string;
}

export interface SolicitudEnvioFacturacion extends EnvioFacturacionResponse {
  estadoPublicacion: Exclude<
    EstadoPublicacionEnvioFacturacion,
    'Pendiente de envío'
  >;
  fechaConsulta: string;
}

export type ResultadoRespuestaFacturacion = 'ACEPTADA' | 'RECHAZADA';

export interface RespuestaFacturacionApi {
  idRespuesta: number;
  responseEventId: string;
  resultado: string;
  motivo: string;
  codigoExternoFacturacion: string | null;
  fechaRespuestaExterna: string | null;
  fechaRecepcionErp: string;
  idSolicitud: number;
  eventIdOriginal: string;
  correlationId: string;
  estadoSolicitud: string;
  idFactura: number;
  numeroFactura: string;
  versionFactura: number;
  idOrden: number;
  razonSocialProveedor: string;
  montoTotalFactura: number | null;
  saldoPendienteFactura: number | null;
  estadoActualFactura: string;
  idempotente: boolean;
  mensaje: string;
}

export interface RespuestaFacturacion
  extends Omit<RespuestaFacturacionApi, 'resultado'> {
  resultado: ResultadoRespuestaFacturacion;
  fechaConsulta: string;
}

export type SemaforoKpi06 = 'VERDE' | 'AMARILLO' | 'ROJO' | 'SIN_DATOS';

export interface FacturaEvaluadaKpi06Api {
  idFactura: number;
  numeroFactura: string;
  idOrden: number;
  idProveedor: number;
  razonSocialProveedor: string;
  fechaEmision: string;
  montoTotal: number | null;
  idValidacionVigente: number;
  versionVigente: number | null;
  fechaEvaluacionVigente: string;
  estadoMatching: 'CONFORME' | 'OBSERVADA';
  conciliadaCorrectamente: boolean;
  detalleDiferencia: string;
}

export interface DashboardKpi06Api {
  codigoKpi: 'KPI-06';
  nombreKpi: string;
  unidadMedida: '%';
  fechaDesde: string | null;
  fechaHasta: string | null;
  fechaCorte: string;
  rolConsultante: string;
  porcentajeConciliadas: number;
  metaPorcentaje: number;
  cumpleMeta: boolean;
  semaforo: SemaforoKpi06;
  interpretacion: string;
  totalFacturasEvaluadas: number;
  facturasConciliadasCorrectamente: number;
  facturasConDiferencias: number;
  evaluacionesHistoricasDescartadasPorVigencia: number;
  detalleFacturas: FacturaEvaluadaKpi06Api[];
}