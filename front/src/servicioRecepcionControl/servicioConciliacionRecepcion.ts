export interface LineaOrdenConciliable {
    idDetalle: number;
    cantidad: number;
    producto: {
        descripcion: string;
    };
}

export interface OrdenConciliable {
    idOrden: number;
    numero: string;
    detalles: LineaOrdenConciliable[];
}

export interface NotificacionDespachoResponse {
    idEvento?: number;
    idRecepcion: number;
    estadoEnvio: string;
    messageIdPubsub: string | null;
    mensaje: string;
}

const API_BASE =
    import.meta.env.VITE_API_URL?.trim() || "http://localhost:8084/api";

export async function consultarOrdenParaConciliacion(
    idOrden: number,
): Promise<OrdenConciliable> {
    const baseOrdenes =
        import.meta.env.VITE_ORDEN_COMPRA_API?.trim() ||
        `${API_BASE}/ordenes`;

    const respuesta = await fetch(
        `${baseOrdenes.replace(/\/+$/, "")}/${encodeURIComponent(idOrden)}`,
        { headers: { Accept: "application/json" } },
    );

    if (!respuesta.ok) {
        throw new Error(
            respuesta.status === 404
                ? `Backend no encontró la orden ${idOrden}.`
                : `La API de órdenes respondió HTTP ${respuesta.status}.`,
        );
    }

    return (await respuesta.json()) as OrdenConciliable;
}

export async function notificarDisponibilidadDespachos(
    idRecepcion: number,
    ubicacionAlmacen = "ALMACEN_ZONA_SUR",
    observacion = "Conciliación conforme aprobada desde Recepción y Control",
): Promise<NotificacionDespachoResponse> {
    const respuesta = await fetch(
        `${API_BASE.replace(/\/+$/, "")}/disponibilidad-despachos/notificar`,
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json",
            },
            body: JSON.stringify({
                idRecepcion,
                ubicacionAlmacen,
                observacion,
            }),
        },
    );

    const datos = await respuesta.json().catch(() => null);

    if (!respuesta.ok) {
        throw new Error(
            datos?.mensaje ||
                datos?.message ||
                `Error al notificar a Despachos (HTTP ${respuesta.status})`,
        );
    }

    return datos as NotificacionDespachoResponse;
}