export interface DetalleRecepcion {
    idDetalleOrden: number;
    cantidadRecibida: number;

    // IDs que vienen de la base de datos para editar la recepción.
    idDetalleRecepcion?: number;
    productoId?: number;
}

export type EstadoRecepcion =
    | "Pendiente de inspección"
    | "En inspección"
    | "Validada"
    | "Anulada"
    | "Rechazada"
    | "Rechazado por despacho";

export interface CostoTransporte {
    importeCentavos: number;
    concepto: string;
    comprobante: string;
}

export interface RecepcionRegistrada {
    idRecepcion: number;
    idOrden: number;
    fecha: string;
    documento: string;
    estado: EstadoRecepcion;
    detalles: DetalleRecepcion[];

    almacen?: string;
    observacion?: string;
    inspeccionIniciada?: boolean;

    responsableCorreccion?: string;
    fechaCorreccion?: string;
    costoTransporte?: CostoTransporte;
}

export interface DatosRecepcion {
    idOrden: number;
    fecha: string;
    documento: string;
    detalles: {
        idDetalleOrden: number;
        cantidad: string;
    }[];
}

export interface DatosCorreccionRecepcion
    extends Omit<DatosRecepcion, "idOrden"> {
    responsable: string;
}