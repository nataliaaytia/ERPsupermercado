import { useState } from "react";
import type { FormEvent } from "react";
import type {
    OrdenCompra,
    RecepcionValidada,
} from "../servicioOrdenesCompra/tipos";
import {
    motivoBloqueoRecepcion,
} from "./registroRecepcion";
import type {
    RecepcionRegistrada,
} from "./tiposRecepcion";

const API_RECEPCIONES = "http://localhost:8084/api/recepciones";

interface Props {
    recepcion: RecepcionRegistrada;
    orden?: OrdenCompra;
    recepcionesValidadas: readonly RecepcionValidada[];
    inspeccionRegistrada?: boolean;
    onActualizada?: () => void;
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

async function leerRespuesta(
    respuesta: Response,
): Promise<unknown> {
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

function mensajeErrorApi(
    datos: unknown,
    mensajeAlternativo: string,
): string {
    if (typeof datos === "string" && datos.trim()) {
        return datos;
    }

    if (esObjeto(datos)) {
        const mensaje =
            datos.detail ??
            datos.message ??
            datos.reason ??
            datos.title;

        if (typeof mensaje === "string" && mensaje.trim()) {
            return mensaje;
        }
    }

    return mensajeAlternativo;
}

export default function EditorRecepcion({
    recepcion,
    orden,
    recepcionesValidadas,
    inspeccionRegistrada = false,
    onActualizada,
}: Props) {
    const [editando, setEditando] = useState(false);
    const [fecha, setFecha] = useState("");
    const [documento, setDocumento] = useState("");
    const [almacen, setAlmacen] = useState("");
    const [observacion, setObservacion] = useState("");
    const [responsable, setResponsable] = useState("");
    const [cantidades, setCantidades] = useState<Record<number, string>>({});
    const [error, setError] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [guardando, setGuardando] = useState(false);

    const inspeccionBloqueada =
        inspeccionRegistrada || recepcion.inspeccionIniciada === true;

    const bloqueo = inspeccionBloqueada
        ? "La inspección ya comenzó y la recepción no se puede editar."
        : motivoBloqueoRecepcion(recepcion, recepcionesValidadas);

    const detallesEditables = recepcion.detalles.every(
        linea =>
            linea.idDetalleRecepcion != null &&
            linea.productoId != null,
    );

    function abrir() {
        setFecha(recepcion.fecha);
        setDocumento(recepcion.documento);
        setAlmacen(recepcion.almacen ?? "");
        setObservacion(recepcion.observacion ?? "");
        setResponsable("");
        setCantidades(
            Object.fromEntries(
                recepcion.detalles.map(linea => [
                    linea.idDetalleRecepcion ?? linea.idDetalleOrden,
                    String(linea.cantidadRecibida),
                ]),
            ),
        );
        setError("");
        setMensaje("");
        setEditando(true);
    }

    async function guardar(
        evento: FormEvent<HTMLFormElement>,
    ) {
        evento.preventDefault();
        setError("");
        setMensaje("");

        if (bloqueo) {
            setError(bloqueo);
            return;
        }

        if (!detallesEditables) {
            setError(
                "No se puede editar: faltan los identificadores de los detalles guardados.",
            );
            return;
        }

        if (!fecha.trim()) {
            setError("Ingresa la fecha de recepción.");
            return;
        }

        if (!documento.trim()) {
            setError("Ingresa el documento de recepción.");
            return;
        }

        if (!almacen.trim()) {
            setError("Ingresa el almacén.");
            return;
        }

        if (!responsable.trim()) {
            setError("Ingresa el responsable de la corrección.");
            return;
        }

        const detalles = recepcion.detalles.map(linea => {
            const idDetalle = linea.idDetalleRecepcion!;
            const texto = cantidades[idDetalle]?.trim() ?? "";
            const cantidadRecibida = Number(texto);

            if (
                !/^\d+$/.test(texto) ||
                !Number.isSafeInteger(cantidadRecibida) ||
                cantidadRecibida <= 0
            ) {
                throw new Error(
                    `Ingresa una cantidad entera mayor que cero para el producto ${linea.productoId}.`,
                );
            }

            return {
                idDetalle,
                productoId: linea.productoId!,
                cantidadRecibida,
            };
        });

        if (guardando) {
            return;
        }

        setGuardando(true);

        try {
            const respuesta = await fetch(
                `${API_RECEPCIONES}/${recepcion.idRecepcion}`,
                {
                    method: "PUT",
                    headers: {
                        Accept: "application/json",
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        fecha,
                        documento: documento.trim(),
                        responsable: responsable.trim(),
                        almacen: almacen.trim(),
                        observacion: observacion.trim() || null,
                        detalles,
                    }),
                },
            );

            const resultado = await leerRespuesta(respuesta);

            if (!respuesta.ok) {
                throw new Error(
                    mensajeErrorApi(
                        resultado,
                        `Recepción y Control respondió HTTP ${respuesta.status}.`,
                    ),
                );
            }

            setEditando(false);
            setMensaje(
                `Corrección guardada por ${responsable.trim()}.`,
            );
            onActualizada?.();
        } catch (fallo) {
            setError(
                fallo instanceof Error
                    ? fallo.message
                    : "No se pudo guardar la corrección.",
            );
        } finally {
            setGuardando(false);
        }
    }

    return (
        <div className="ordenes-compra__tarjeta">
            {recepcion.responsableCorreccion && (
                <p>
                    Última corrección: {recepcion.responsableCorreccion}
                    {recepcion.fechaCorreccion
                        ? ` · ${new Date(
                              recepcion.fechaCorreccion,
                          ).toLocaleString("es-BO")}`
                        : ""}
                </p>
            )}

            {mensaje && (
                <p
                    className="ordenes-compra__exito"
                    role="status"
                >
                    {mensaje}
                </p>
            )}

            {bloqueo && !editando && (
                <p
                    className="ordenes-compra__error"
                    role="alert"
                >
                    {bloqueo}
                </p>
            )}

            {editando ? (
                <form
                    className="ordenes-compra__tarjeta"
                    onSubmit={guardar}
                    noValidate
                >
                    <h2>
                        Corregir recepción de{" "}
                        {orden?.numero ?? `la orden #${recepcion.idOrden}`}
                    </h2>

                    <label className="ordenes-compra__campo">
                        Fecha de recepción
                        <input
                            type="date"
                            value={fecha}
                            onChange={evento =>
                                setFecha(evento.target.value)
                            }
                            required
                        />
                    </label>

                    <label className="ordenes-compra__campo">
                        Número de documento
                        <input
                            type="text"
                            value={documento}
                            maxLength={100}
                            onChange={evento =>
                                setDocumento(evento.target.value)
                            }
                            required
                        />
                    </label>

                    <label className="ordenes-compra__campo">
                        Almacén
                        <input
                            type="text"
                            value={almacen}
                            maxLength={100}
                            onChange={evento =>
                                setAlmacen(evento.target.value)
                            }
                            required
                        />
                    </label>

                    <label className="ordenes-compra__campo">
                        Responsable de la corrección
                        <input
                            type="text"
                            value={responsable}
                            maxLength={100}
                            onChange={evento =>
                                setResponsable(evento.target.value)
                            }
                            required
                        />
                    </label>

                    <label className="ordenes-compra__campo">
                        Observación
                        <textarea
                            value={observacion}
                            maxLength={500}
                            onChange={evento =>
                                setObservacion(evento.target.value)
                            }
                        />
                    </label>

                    {recepcion.detalles.map(linea => {
                        const idDetalle =
                            linea.idDetalleRecepcion ??
                            linea.idDetalleOrden;

                        return (
                            <label
                                key={idDetalle}
                                className="ordenes-compra__campo"
                            >
                                Producto {linea.productoId ?? "sin identificar"}
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={cantidades[idDetalle] ?? ""}
                                    onChange={evento => {
                                        const valor =
                                            evento.target.value;

                                        setCantidades(actual => ({
                                            ...actual,
                                            [idDetalle]: valor,
                                        }));
                                    }}
                                    required
                                />
                            </label>
                        );
                    })}

                    {error && (
                        <p
                            className="ordenes-compra__error"
                            role="alert"
                        >
                            {error}
                        </p>
                    )}

                    <div className="ordenes-compra__resumen">
                        <button type="submit" disabled={guardando}>
                            {guardando
                                ? "Guardando…"
                                : "Guardar corrección"}
                        </button>

                        <button
                            type="button"
                            disabled={guardando}
                            onClick={() => setEditando(false)}
                        >
                            Cancelar
                        </button>
                    </div>
                </form>
            ) : (
                <button
                    type="button"
                    disabled={Boolean(bloqueo) || !detallesEditables}
                    onClick={abrir}
                    title={
                        !detallesEditables
                            ? "La recepción no tiene IDs de detalle del backend."
                            : undefined
                    }
                >
                    Editar recepción
                </button>
            )}
        </div>
    );
}