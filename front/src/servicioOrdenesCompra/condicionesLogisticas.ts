// NATALIA - SCRUM 524

import {
    cargarOrdenesCompra,
    guardarOrdenesCompra,
} from "./compromisosEntrega";
import type {
    CondicionesLogisticas,
    OrdenCompra,
} from "./tipos";

function obtenerBaseApi(): string {
    return "http://localhost:8083/api/ordenes-compra";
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
        return "No se encontró la orden o sus condiciones logísticas.";
    }

    if (respuesta.status === 409) {
        return "No se pueden modificar las condiciones de una orden cerrada o anulada.";
    }

    return `La API de Órdenes respondió HTTP ${respuesta.status}.`;
}

function validarDatosCondiciones(
    idOrden: number,
    datos: CondicionesLogisticas,
): CondicionesLogisticas {
    if (!Number.isSafeInteger(idOrden) || idOrden <= 0) {
        throw new Error("El identificador de la orden no es válido.");
    }

    const condiciones: CondicionesLogisticas = {
        destino: datos.destino.trim(),
        horario: datos.horario.trim(),
        responsableEntrega: datos.responsableEntrega.trim(),
    };

    if (
        !condiciones.destino ||
        !condiciones.horario ||
        !condiciones.responsableEntrega
    ) {
        throw new Error(
            "Completa el destino, el horario y el responsable de entrega.",
        );
    }

    if (condiciones.destino.length > 255) {
        throw new Error(
            "El destino no puede superar 255 caracteres.",
        );
    }

    if (condiciones.horario.length > 100) {
        throw new Error(
            "El horario no puede superar 100 caracteres.",
        );
    }

    if (condiciones.responsableEntrega.length > 100) {
        throw new Error(
            "El responsable no puede superar 100 caracteres.",
        );
    }

    return condiciones;
}

function validarRespuestaCondiciones(
    valor: unknown,
    idOrdenEsperado: number,
): CondicionesLogisticas {
    if (
        !esObjeto(valor) ||
        valor.idOrden !== idOrdenEsperado ||
        typeof valor.destinoEntrega !== "string" ||
        typeof valor.horarioEntrega !== "string" ||
        typeof valor.responsableEntrega !== "string"
    ) {
        throw new Error(
            "La API devolvió condiciones logísticas con formato no válido.",
        );
    }

    return {
        destino: valor.destinoEntrega,
        horario: valor.horarioEntrega,
        responsableEntrega: valor.responsableEntrega,
    };
}

export async function consultarCondicionesLogisticasApi(
    idOrden: number,
): Promise<CondicionesLogisticas | null> {
    if (!Number.isSafeInteger(idOrden) || idOrden <= 0) {
        throw new Error("El identificador de la orden no es válido.");
    }

    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${obtenerBaseApi()}/${encodeURIComponent(idOrden)}/condiciones-logisticas`,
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

    // El backend responde 404 cuando la orden todavía no tiene
    // condiciones logísticas registradas.
    if (respuesta.status === 404) {
        return null;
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

    return validarRespuestaCondiciones(resultado, idOrden);
}

export async function guardarCondicionesLogisticasApi(
    idOrden: number,
    datos: CondicionesLogisticas,
): Promise<CondicionesLogisticas> {
    const condiciones = validarDatosCondiciones(idOrden, datos);
    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${obtenerBaseApi()}/${encodeURIComponent(idOrden)}/condiciones-logisticas`,
            {
                method: "PUT",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    destinoEntrega: condiciones.destino,
                    horarioEntrega: condiciones.horario,
                    responsableEntrega:
                        condiciones.responsableEntrega,
                }),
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

    let resultado: unknown;

    try {
        resultado = await respuesta.json();
    } catch (fallo) {
        throw new Error(
            "La API de Órdenes no devolvió una respuesta JSON válida.",
            { cause: fallo },
        );
    }

    return validarRespuestaCondiciones(resultado, idOrden);
}

export function puedeEditarLogistica(
    orden: OrdenCompra,
): boolean {
    const estado = orden.estado.trim().toLowerCase();

    return estado !== "cerrada" && estado !== "anulada";
}

export function guardarCondicionesLogisticas(
    idOrden: number,
    datos: CondicionesLogisticas,
): OrdenCompra[] {
    const ordenes = cargarOrdenesCompra();

    const orden = ordenes.find(
        item => item.idOrden === idOrden,
    );

    if (!orden) {
        throw new Error("La orden ya no está disponible.");
    }

    if (!puedeEditarLogistica(orden)) {
        throw new Error(
            "No se pueden cambiar las condiciones de una orden cerrada o anulada.",
        );
    }

    const condicionesLogisticas = validarDatosCondiciones(
        idOrden,
        datos,
    );

    const actualizadas = ordenes.map(item =>
        item.idOrden === idOrden
            ? { ...item, condicionesLogisticas }
            : item,
    );

    guardarOrdenesCompra(actualizadas);

    return actualizadas;
}