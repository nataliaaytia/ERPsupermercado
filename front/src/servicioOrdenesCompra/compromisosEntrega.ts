// NATALIA - SCRUM 523

import type {
    CompromisoEntrega,
    DatosCompromisoEntrega,
    DetalleOrdenCompra,
    OrdenCompra,
} from "./tipos";

import {
    obtenerCompras,
    actualizarCompras,
} from "../requisicionesCotizaciones/almacenCompras";

export interface CompromisoEntregaApi {
    idCompromiso: number;
    idOrden: number;
    idDetalle: number;
    productoId: number;
    fechaEntrega: string;
    cantidad: number;
    estado: string;
    observacion: string | null;
}

export function fechaHoy(): string {
    const fecha = new Date();

    return [
        fecha.getFullYear(),
        String(fecha.getMonth() + 1).padStart(2, "0"),
        String(fecha.getDate()).padStart(2, "0"),
    ].join("-");
}

function fechaValida(valor: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;

    const fecha = new Date(`${valor}T00:00:00.000Z`);

    return (
        Number.isFinite(fecha.getTime()) &&
        fecha.toISOString().slice(0, 10) === valor
    );
}

function esObjeto(
    valor: unknown,
): valor is Record<string, unknown> {
    return (
        typeof valor === "object" &&
        valor !== null &&
        !Array.isArray(valor)
    );
}

function obtenerBaseApi(): string {
    return "http://localhost:8083/api/ordenes-compra";
}

async function mensajeErrorApi(
    respuesta: Response,
): Promise<string> {
    const contenido = await respuesta.text();

    if (contenido) {
        try {
            const datos: unknown = JSON.parse(contenido);

            if (esObjeto(datos)) {
                const mensaje =
                    datos.detail ??
                    datos.message ??
                    datos.error;

                if (typeof mensaje === "string" && mensaje.trim()) {
                    return mensaje;
                }
            }
        } catch {
            if (!contenido.trim().startsWith("<")) {
                return contenido;
            }
        }
    }

    if (respuesta.status === 404) {
        return "No se encontró la orden o el compromiso solicitado.";
    }

    if (respuesta.status === 409) {
        return "La orden no permite registrar el compromiso o la cantidad supera el saldo.";
    }

    return `La API de Órdenes respondió HTTP ${respuesta.status}.`;
}

function esCompromisoApi(
    valor: unknown,
): valor is CompromisoEntregaApi {
    return (
        esObjeto(valor) &&
        Number.isSafeInteger(valor.idCompromiso) &&
        Number(valor.idCompromiso) > 0 &&
        Number.isSafeInteger(valor.idOrden) &&
        Number(valor.idOrden) > 0 &&
        Number.isSafeInteger(valor.idDetalle) &&
        Number(valor.idDetalle) > 0 &&
        Number.isSafeInteger(valor.productoId) &&
        Number(valor.productoId) > 0 &&
        typeof valor.fechaEntrega === "string" &&
        fechaValida(valor.fechaEntrega) &&
        Number.isSafeInteger(valor.cantidad) &&
        Number(valor.cantidad) > 0 &&
        typeof valor.estado === "string" &&
        (
            valor.observacion === null ||
            typeof valor.observacion === "string"
        )
    );
}

export async function consultarCompromisosApi(
    idOrden: number,
): Promise<CompromisoEntregaApi[]> {
    if (!Number.isSafeInteger(idOrden) || idOrden <= 0) {
        throw new Error("El identificador de la orden no es válido.");
    }

    const base = obtenerBaseApi();
    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${base}/${encodeURIComponent(idOrden)}/compromisos`,
            {
                method: "GET",
                headers: {
                    Accept: "application/json",
                },
            },
        );
    } catch (fallo) {
        throw new Error(
            fallo instanceof Error
                ? `No se pudo conectar con la API de Órdenes: ${fallo.message}`
                : "No se pudo conectar con la API de Órdenes.",
            { cause: fallo },
        );
    }

    if (!respuesta.ok) {
        throw new Error(await mensajeErrorApi(respuesta));
    }

    let datos: unknown;

    try {
        datos = await respuesta.json();
    } catch (fallo) {
        throw new Error(
            "La API de Órdenes no devolvió una respuesta JSON válida.",
            { cause: fallo },
        );
    }

    if (
        !Array.isArray(datos) ||
        !datos.every(esCompromisoApi) ||
        datos.some(compromiso => compromiso.idOrden !== idOrden)
    ) {
        throw new Error(
            "La API de Órdenes devolvió compromisos con formato no válido.",
        );
    }

    return datos;
}

export async function consultarOrdenesAprobadasApi(): Promise<OrdenCompra[]> {
    const base = obtenerBaseApi();
    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${base}/buscar?estado=APROBADA&page=0&size=100`,
            {
                method: "GET",
                headers: {
                    Accept: "application/json",
                },
            },
        );
    } catch (fallo) {
        throw new Error(
            fallo instanceof Error
                ? `No se pudo conectar con la API de Órdenes: ${fallo.message}`
                : "No se pudo conectar con la API de Órdenes.",
            { cause: fallo },
        );
    }

    if (!respuesta.ok) {
        throw new Error(await mensajeErrorApi(respuesta));
    }

    let pagina: unknown;

    try {
        pagina = await respuesta.json();
    } catch (fallo) {
        throw new Error(
            "La API de Órdenes no devolvió una respuesta JSON válida.",
            { cause: fallo },
        );
    }

    if (!esObjeto(pagina) || !Array.isArray(pagina.content)) {
        throw new Error(
            "La API de Órdenes devolvió una lista con formato no válido.",
        );
    }

    return Promise.all(
        pagina.content.map(async (resumen: unknown) => {
            if (
                !esObjeto(resumen) ||
                typeof resumen.idOrden !== "number" ||
                !Number.isSafeInteger(resumen.idOrden) ||
                resumen.idOrden <= 0 ||
                typeof resumen.numero !== "string" ||
                typeof resumen.fecha !== "string" ||
                !fechaValida(resumen.fecha) ||
                typeof resumen.estado !== "string" ||
                typeof resumen.total !== "number" ||
                !Number.isFinite(resumen.total)
            ) {
                throw new Error(
                    "La API devolvió una orden con formato no válido.",
                );
            }

            const idOrden = resumen.idOrden;
            let respuestaDetalle: Response;

            try {
                respuestaDetalle = await fetch(
                    `${base}/${encodeURIComponent(idOrden)}`,
                    {
                        method: "GET",
                        headers: {
                            Accept: "application/json",
                        },
                    },
                );
            } catch (fallo) {
                throw new Error(
                    `No se pudieron consultar las líneas de la orden ${idOrden}.`,
                    { cause: fallo },
                );
            }

            if (!respuestaDetalle.ok) {
                throw new Error(
                    await mensajeErrorApi(respuestaDetalle),
                );
            }

            let datosDetalle: unknown;

            try {
                datosDetalle = await respuestaDetalle.json();
            } catch (fallo) {
                throw new Error(
                    "La API devolvió el detalle de la orden en formato no válido.",
                    { cause: fallo },
                );
            }

            if (
                !esObjeto(datosDetalle) ||
                datosDetalle.idOrden !== idOrden ||
                !Array.isArray(datosDetalle.detalles)
            ) {
                throw new Error(
                    `La orden ${idOrden} no devolvió sus líneas correctamente.`,
                );
            }

            const detalles: DetalleOrdenCompra[] =
                datosDetalle.detalles.map((item: unknown) => {
                    if (
                        !esObjeto(item) ||
                        typeof item.idDetalle !== "number" ||
                        !Number.isSafeInteger(item.idDetalle) ||
                        item.idDetalle <= 0 ||
                        typeof item.productoId !== "number" ||
                        !Number.isSafeInteger(item.productoId) ||
                        item.productoId <= 0 ||
                        typeof item.cantidad !== "number" ||
                        !Number.isSafeInteger(item.cantidad) ||
                        item.cantidad <= 0 ||
                        typeof item.precio !== "number" ||
                        !Number.isFinite(item.precio) ||
                        typeof item.subtotal !== "number" ||
                        !Number.isFinite(item.subtotal)
                    ) {
                        throw new Error(
                            `Una línea de la orden ${idOrden} tiene datos no válidos.`,
                        );
                    }

                    return {
                        idDetalle: item.idDetalle,
                        producto: {
                            idProducto: item.productoId,
                            descripcion: `Producto ${item.productoId}`,
                        },
                        cantidad: item.cantidad,
                        precio: item.precio,
                        subtotal: item.subtotal,
                        compromisos: [],
                    };
                });

            return {
                idOrden,
                idOfertaOrigen:
                    typeof resumen.idOferta === "number"
                        ? resumen.idOferta
                        : undefined,
                numero: resumen.numero,
                fecha: resumen.fecha,
                estado: resumen.estado,
                total: resumen.total,
                observacion:
                    typeof datosDetalle.observacion === "string"
                        ? datosDetalle.observacion
                        : "",
                detalles,
            };
        }),
    );
}

export async function registrarCompromisoApi(
    datos: DatosCompromisoEntrega,
): Promise<CompromisoEntregaApi> {
    if (
        !Number.isSafeInteger(datos.idOrden) ||
        datos.idOrden <= 0 ||
        !Number.isSafeInteger(datos.idDetalle) ||
        datos.idDetalle <= 0
    ) {
        throw new Error("Los identificadores de orden y línea no son válidos.");
    }

    if (!fechaValida(datos.fechaEntrega)) {
        throw new Error("La fecha de entrega no es válida.");
    }

    if (!/^\d+$/.test(datos.cantidad.trim())) {
        throw new Error(
            "La cantidad debe ser un número entero mayor que cero.",
        );
    }

    const cantidad = Number(datos.cantidad);

    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw new Error(
            "La cantidad debe ser un número entero mayor que cero.",
        );
    }

    const base = obtenerBaseApi();
    const url =
        `${base}/${encodeURIComponent(datos.idOrden)}` +
        `/detalles/${encodeURIComponent(datos.idDetalle)}/compromisos`;

    let respuesta: Response;

    try {
        respuesta = await fetch(url, {
            method: "POST",
            headers: {
                Accept: "application/json",
                "Content-Type": "application/json",
            },
            body: JSON.stringify({
                fechaEntrega: datos.fechaEntrega,
                cantidad,
                observacion: datos.observacion.trim() || null,
            }),
        });
    } catch (fallo) {
        throw new Error(
            fallo instanceof Error
                ? `No se pudo conectar con la API de Órdenes: ${fallo.message}`
                : "No se pudo conectar con la API de Órdenes.",
            { cause: fallo },
        );
    }

    if (!respuesta.ok) {
        throw new Error(await mensajeErrorApi(respuesta));
    }

    let resultado: unknown;

    try {
        resultado = await respuesta.json();
    } catch (fallo) {
        throw new Error(
            "La API de Órdenes no devolvió una respuesta JSON válida.",
            { cause: fallo },
        );
    }

    if (
        !esCompromisoApi(resultado) ||
        resultado.idOrden !== datos.idOrden ||
        resultado.idDetalle !== datos.idDetalle
    ) {
        throw new Error(
            "La API de Órdenes devolvió un compromiso con formato no válido.",
        );
    }

    return resultado;
}

function esCompromiso(
    valor: unknown,
): valor is CompromisoEntrega {
    return (
        esObjeto(valor) &&
        Number.isSafeInteger(valor.idCompromiso) &&
        Number(valor.idCompromiso) > 0 &&
        typeof valor.fechaEntrega === "string" &&
        fechaValida(valor.fechaEntrega) &&
        Number.isSafeInteger(valor.cantidad) &&
        Number(valor.cantidad) > 0 &&
        typeof valor.estado === "string" &&
        typeof valor.observacion === "string"
    );
}

function esDetalle(
    valor: unknown,
): valor is DetalleOrdenCompra {
    return (
        esObjeto(valor) &&
        Number.isSafeInteger(valor.idDetalle) &&
        Number(valor.idDetalle) > 0 &&
        esObjeto(valor.producto) &&
        Number.isSafeInteger(valor.producto.idProducto) &&
        Number(valor.producto.idProducto) > 0 &&
        typeof valor.producto.descripcion === "string" &&
        Number.isSafeInteger(valor.cantidad) &&
        Number(valor.cantidad) > 0 &&
        typeof valor.precio === "number" &&
        Number.isFinite(valor.precio) &&
        typeof valor.subtotal === "number" &&
        Number.isFinite(valor.subtotal) &&
        (
            valor.compromisos === undefined ||
            (
                Array.isArray(valor.compromisos) &&
                valor.compromisos.every(esCompromiso)
            )
        )
    );
}

function esOrden(valor: unknown): valor is OrdenCompra {
    if (!esObjeto(valor) || !Array.isArray(valor.detalles)) {
        return false;
    }

    return (
        Number.isSafeInteger(valor.idOrden) &&
        Number(valor.idOrden) > 0 &&
        typeof valor.numero === "string" &&
        typeof valor.fecha === "string" &&
        fechaValida(valor.fecha) &&
        typeof valor.estado === "string" &&
        typeof valor.total === "number" &&
        Number.isFinite(valor.total) &&
        typeof valor.observacion === "string" &&
        valor.detalles.every(esDetalle) &&
        new Set(
            valor.detalles.map(detalle => detalle.idDetalle),
        ).size === valor.detalles.length
    );
}

export function cargarOrdenesCompra(): OrdenCompra[] {
    const estado = obtenerCompras();

    if (estado.errorCarga) {
        throw new Error(estado.errorCarga);
    }

    const datos = estado.ordenes;

    if (
        !datos.every(esOrden) ||
        new Set(datos.map(orden => orden.idOrden)).size !== datos.length
    ) {
        throw new Error(
            "Los datos guardados de órdenes de compra no son válidos.",
        );
    }

    return datos;
}

export function guardarOrdenesCompra(
    ordenes: OrdenCompra[],
): void {
    if (
        !ordenes.every(esOrden) ||
        new Set(ordenes.map(orden => orden.idOrden)).size !== ordenes.length
    ) {
        throw new Error(
            "Los datos de las órdenes de compra no son válidos.",
        );
    }

    actualizarCompras(actual =>
        actual.ordenes === ordenes
            ? actual
            : { ...actual, ordenes },
    );
}

export function cantidadComprometida(
    detalle: DetalleOrdenCompra,
): number {
    return (detalle.compromisos ?? []).reduce(
        (total, compromiso) => total + compromiso.cantidad,
        0,
    );
}

export function agregarCompromiso(
    ordenes: OrdenCompra[],
    datos: DatosCompromisoEntrega,
    hoy: string,
): OrdenCompra[] {
    const orden = ordenes.find(
        item => item.idOrden === datos.idOrden,
    );

    if (!orden || orden.estado !== "Confirmada") {
        throw new Error(
            "Solo puedes registrar entregas en una orden confirmada.",
        );
    }

    const detalle = orden.detalles.find(
        item => item.idDetalle === datos.idDetalle,
    );

    if (!detalle) {
        throw new Error("Selecciona una línea de la orden.");
    }

    if (
        !fechaValida(datos.fechaEntrega) ||
        !fechaValida(hoy) ||
        datos.fechaEntrega < hoy ||
        datos.fechaEntrega < orden.fecha
    ) {
        throw new Error(
            "La fecha debe ser válida y no anterior a hoy ni a la fecha de la orden.",
        );
    }

    if (!/^\d+$/.test(datos.cantidad.trim())) {
        throw new Error(
            "La cantidad debe ser un número entero mayor que cero.",
        );
    }

    const cantidad = Number(datos.cantidad);

    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw new Error(
            "La cantidad debe ser un número entero mayor que cero.",
        );
    }

    const acumulado = cantidadComprometida(detalle);

    if (
        !Number.isSafeInteger(acumulado) ||
        cantidad > detalle.cantidad - acumulado
    ) {
        throw new Error(
            `La cantidad supera el saldo de la línea: ${Math.max(
                0,
                detalle.cantidad - acumulado,
            )}.`,
        );
    }

    const ids = ordenes.flatMap(item =>
        item.detalles.flatMap(linea =>
            (linea.compromisos ?? []).map(
                compromiso => compromiso.idCompromiso,
            ),
        ),
    );

    const idCompromiso =
        ids.reduce((maximo, id) => Math.max(maximo, id), 0) + 1;

    if (!Number.isSafeInteger(idCompromiso)) {
        throw new Error(
            "No se pudo asignar el identificador del compromiso.",
        );
    }

    const compromiso: CompromisoEntrega = {
        idCompromiso,
        fechaEntrega: datos.fechaEntrega,
        cantidad,
        estado: "Pendiente",
        observacion: datos.observacion.trim(),
    };

    return ordenes.map(item =>
        item.idOrden !== orden.idOrden
            ? item
            : {
                ...item,
                detalles: item.detalles.map(linea =>
                    linea.idDetalle !== detalle.idDetalle
                        ? linea
                        : {
                            ...linea,
                            compromisos: [
                                ...(linea.compromisos ?? []),
                                compromiso,
                            ],
                        },
                ),
            },
    );
}

export function registrarCompromiso(
    datos: DatosCompromisoEntrega,
): OrdenCompra[] {
    const ordenes = agregarCompromiso(
        cargarOrdenesCompra(),
        datos,
        fechaHoy(),
    );

    guardarOrdenesCompra(ordenes);

    return ordenes;
}