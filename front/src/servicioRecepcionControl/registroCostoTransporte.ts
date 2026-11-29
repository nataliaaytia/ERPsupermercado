import { actualizarCompras } from "../requisicionesCotizaciones/almacenCompras";
import { motivoBloqueoRecepcion } from "./registroRecepcion";
import type { CostoTransporte } from "./tiposRecepcion";

const API_RECEPCIONES = "http://localhost:8084/api/recepciones";

export interface DatosCostoTransporte {
    importe: string;
    concepto: string;
    comprobante: string;
}

function convertirACentavos(valor: string): number {
    const texto = valor.trim();

    if (!/^\d+(?:[.,]\d{1,2})?$/.test(texto)) {
        throw new Error(
            "Ingresa un importe de cero o más, con hasta dos decimales.",
        );
    }

    const [entero, decimal = ""] = texto.replace(",", ".").split(".");
    const centavos = Number(entero + decimal.padEnd(2, "0"));

    if (!Number.isSafeInteger(centavos)) {
        throw new Error("El importe es demasiado grande.");
    }

    return centavos;
}

function validarDatos(datos: DatosCostoTransporte): {
    importeCentavos: number;
    concepto: string;
    comprobante: string;
} {
    const importeCentavos = convertirACentavos(datos.importe);
    const concepto = datos.concepto.trim();
    const comprobante = datos.comprobante.trim();

    if (!concepto || !comprobante) {
        throw new Error(
            "Completa el concepto y la referencia del comprobante.",
        );
    }

    if (concepto.length > 255) {
        throw new Error("El concepto no puede superar 255 caracteres.");
    }

    if (comprobante.length > 100) {
        throw new Error(
            "El comprobante no puede superar 100 caracteres.",
        );
    }

    return {
        importeCentavos,
        concepto,
        comprobante,
    };
}

async function leerRespuesta(respuesta: Response): Promise<unknown> {
    const texto = await respuesta.text();

    if (!texto.trim()) {
        return null;
    }

    try {
        return JSON.parse(texto) as unknown;
    } catch {
        return texto;
    }
}

function obtenerMensajeError(
    datos: unknown,
    mensajeAlternativo: string,
): string {
    if (typeof datos === "string" && datos.trim()) {
        return datos;
    }

    if (
        typeof datos === "object" &&
        datos !== null &&
        !Array.isArray(datos)
    ) {
        const objeto = datos as Record<string, unknown>;
        const mensaje =
            objeto.detail ??
            objeto.message ??
            objeto.reason ??
            objeto.title;

        if (typeof mensaje === "string" && mensaje.trim()) {
            return mensaje;
        }
    }

    return mensajeAlternativo;
}

/**
 * Guarda el costo en el microservicio Recepción y Control.
 * El backend recibe el importe en bolivianos como número decimal.
 */
export async function guardarCostoTransporteApi(
    idRecepcion: number,
    datos: DatosCostoTransporte,
): Promise<CostoTransporte> {
    if (!Number.isSafeInteger(idRecepcion) || idRecepcion <= 0) {
        throw new Error("El identificador de la recepción no es válido.");
    }

    const validos = validarDatos(datos);

    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${API_RECEPCIONES}/${idRecepcion}/costo-transporte`,
            {
                method: "PUT",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    importe: validos.importeCentavos / 100,
                    concepto: validos.concepto,
                    comprobante: validos.comprobante,
                }),
            },
        );
    } catch (fallo) {
        throw new Error(
            fallo instanceof Error
                ? `No se pudo conectar con Recepción y Control: ${fallo.message}`
                : "No se pudo conectar con Recepción y Control.",
        );
    }

    const resultado = await leerRespuesta(respuesta);

    if (!respuesta.ok) {
        throw new Error(
            obtenerMensajeError(
                resultado,
                `Recepción y Control respondió HTTP ${respuesta.status}.`,
            ),
        );
    }

    return {
        importeCentavos: validos.importeCentavos,
        concepto: validos.concepto,
        comprobante: validos.comprobante,
    };
}

/**
 * Conserva la versión local para los componentes que todavía la utilicen.
 */
export function guardarCostoTransporte(
    idRecepcion: number,
    datos: DatosCostoTransporte,
): void {
    actualizarCompras(actual => {
        const recepcion = actual.recepcionesRegistradas.find(
            item => item.idRecepcion === idRecepcion,
        );

        if (!recepcion) {
            throw new Error("No se encontró la recepción.");
        }

        const bloqueo = motivoBloqueoRecepcion(
            recepcion,
            actual.recepcionesValidadas,
        );

        if (bloqueo) {
            throw new Error(bloqueo);
        }

        const validos = validarDatos(datos);

        const costoTransporte: CostoTransporte = {
            importeCentavos: validos.importeCentavos,
            concepto: validos.concepto,
            comprobante: validos.comprobante,
        };

        return {
            ...actual,
            recepcionesRegistradas: actual.recepcionesRegistradas.map(item =>
                item.idRecepcion === idRecepcion
                    ? { ...item, costoTransporte }
                    : item,
            ),
        };
    });
}