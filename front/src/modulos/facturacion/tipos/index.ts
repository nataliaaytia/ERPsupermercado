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
}

export interface ResultadoMatching {
  fecha: string;
  conforme: boolean;
  totalOrden: number;
  totalFacturado: number;
  lineas: LineaMatching[];
  observaciones: string[];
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