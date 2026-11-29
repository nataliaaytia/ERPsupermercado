import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import DisponibilidadDespacho from "./DisponibilidadDespacho";
import HistorialRecepciones from "./HistorialRecepciones";
import RevisionFinalRecepcion from "./RevisionFinalRecepcion";
import DevolucionesRecepcion from "./DevolucionesRecepcion";
import { confirmarRecepcion } from "./validarRecepcion";
import MenuLateral from "../requisicionesCotizaciones/MenuLateral";
import {
    fechaHoy,
    useRequisiciones,
} from "../requisicionesCotizaciones/useRequisiciones";
import { registrarInspeccionCalidad } from "./servicioInspeccionCalidad";
import type { DatosInspeccionCalidad } from "./tiposInspeccion";
import "../requisicionesCotizaciones/Requisiciones.css";
import "../servicioOrdenesCompra/ServicioOrdenesCompra.css";
import "./ServicioRecepcionControl.css";

const API_ORDENES = "http://localhost:8083/api/ordenes-compra";
const API_RECEPCIONES = "http://localhost:8084/api/recepciones";

interface LineaOrdenRecepcion {
    idDetalle: number;
    productoId: number;
    producto: string;
    cantidadOrdenada: number;
    cantidadAceptada: number;
}

interface OrdenDisponibleRecepcion {
    idOrden: number;
    numero: string;
    estado: string;
    lineas: LineaOrdenRecepcion[];
}

const opciones = [
    "Registrar recepción",
    "Recepciones registradas",
    "Validación final",
    "Devoluciones",
    "Disponibilidad para despacho",
];

function esObjeto(valor: unknown): valor is Record<string, unknown> {
    return (
        typeof valor === "object" &&
        valor !== null &&
        !Array.isArray(valor)
    );
}

function esEnteroNoNegativo(valor: unknown): valor is number {
    return (
        typeof valor === "number" &&
        Number.isSafeInteger(valor) &&
        valor >= 0
    );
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
    respuesta: unknown,
    mensajeAlternativo: string,
): string {
    if (typeof respuesta === "string" && respuesta.trim()) {
        return respuesta;
    }

    if (esObjeto(respuesta)) {
        const mensaje =
            respuesta.detail ??
            respuesta.message ??
            respuesta.reason ??
            respuesta.title;

        if (typeof mensaje === "string" && mensaje.trim()) {
            return mensaje;
        }
    }

    return mensajeAlternativo;
}

async function consultarOrdenesParaRecepcion(): Promise<
    OrdenDisponibleRecepcion[]
> {
    let respuestaLista: Response;

    try {
        respuestaLista = await fetch(
            `${API_ORDENES}/buscar?estado=ACEPTADA_PROVEEDOR&page=0&size=100`,
            {
                headers: {
                    Accept: "application/json",
                },
            },
        );
    } catch (fallo) {
        throw new Error(
            fallo instanceof Error
                ? `No se pudo conectar con Órdenes: ${fallo.message}`
                : "No se pudo conectar con Órdenes.",
        );
    }

    const pagina = await leerRespuesta(respuestaLista);

    if (!respuestaLista.ok) {
        throw new Error(
            obtenerMensajeError(
                pagina,
                `Órdenes respondió HTTP ${respuestaLista.status}.`,
            ),
        );
    }

    if (!esObjeto(pagina) || !Array.isArray(pagina.content)) {
        throw new Error(
            "Órdenes devolvió una lista con formato no válido.",
        );
    }

    const resumenes = pagina.content.filter(
        (item): item is Record<string, unknown> =>
            esObjeto(item) &&
            typeof item.idOrden === "number" &&
            Number.isSafeInteger(item.idOrden) &&
            item.idOrden > 0 &&
            typeof item.numero === "string" &&
            typeof item.estado === "string",
    );

    const resultados = await Promise.all(
        resumenes.map(async (resumen): Promise<OrdenDisponibleRecepcion | null> => {
            const idOrden = resumen.idOrden as number;

            let respuestaDetalle: Response;
            let respuestaSaldos: Response;

            try {
                [respuestaDetalle, respuestaSaldos] = await Promise.all([
                    fetch(`${API_ORDENES}/${idOrden}`, {
                        headers: {
                            Accept: "application/json",
                        },
                    }),
                    fetch(`${API_RECEPCIONES}/orden/${idOrden}/saldos`, {
                        headers: {
                            Accept: "application/json",
                        },
                    }),
                ]);
            } catch {
                return null;
            }

            if (respuestaSaldos.status === 409) {
                return null;
            }

            const detalleOrden = await leerRespuesta(respuestaDetalle);
            const saldosRecepcion = await leerRespuesta(respuestaSaldos);

            if (!respuestaDetalle.ok || !respuestaSaldos.ok) {
                return null;
            }

            if (
                !esObjeto(detalleOrden) ||
                !Array.isArray(detalleOrden.detalles) ||
                !esObjeto(saldosRecepcion) ||
                !Array.isArray(saldosRecepcion.detalles)
            ) {
                return null;
            }

            const aceptadasPorProducto = new Map<number, number>();

            for (const saldo of saldosRecepcion.detalles) {
                if (
                    esObjeto(saldo) &&
                    esEnteroNoNegativo(saldo.productoId) &&
                    esEnteroNoNegativo(saldo.cantidadAceptada)
                ) {
                    aceptadasPorProducto.set(
                        saldo.productoId,
                        saldo.cantidadAceptada,
                    );
                }
            }

            const lineas: LineaOrdenRecepcion[] =
                detalleOrden.detalles.map((linea: unknown) => {
                    if (
                        !esObjeto(linea) ||
                        !esEnteroNoNegativo(linea.idDetalle) ||
                        linea.idDetalle <= 0 ||
                        !esEnteroNoNegativo(linea.productoId) ||
                        linea.productoId <= 0 ||
                        !esEnteroNoNegativo(linea.cantidad) ||
                        linea.cantidad <= 0
                    ) {
                        throw new Error(
                            `La orden ${idOrden} contiene una línea inválida.`,
                        );
                    }

                    return {
                        idDetalle: linea.idDetalle,
                        productoId: linea.productoId,
                        producto: `Producto ${linea.productoId}`,
                        cantidadOrdenada: linea.cantidad,
                        cantidadAceptada:
                            aceptadasPorProducto.get(linea.productoId) ?? 0,
                    };
                });

            return {
                idOrden,
                numero: resumen.numero as string,
                estado: resumen.estado as string,
                lineas,
            };
        }),
    );

    return resultados.filter(
        (item): item is OrdenDisponibleRecepcion => item !== null,
    );
}

async function enviarRegistroRecepcion(datos: {
    idOrden: number;
    fecha: string;
    documento: string;
    almacen: string;
    observacion: string;
    detalles: Array<{
        productoId: number;
        cantidad: string;
    }>;
}): Promise<number | null> {
    if (!datos.fecha.trim()) {
        throw new Error("Ingresa la fecha de recepción.");
    }

    if (!datos.documento.trim()) {
        throw new Error("Ingresa el número de documento.");
    }

    if (!datos.almacen.trim()) {
        throw new Error("Ingresa el almacén.");
    }

    const detalles = datos.detalles
        .filter(linea => linea.cantidad.trim())
        .map(linea => {
            const texto = linea.cantidad.trim();
            const cantidad = Number(texto);

            if (
                !/^\d+$/.test(texto) ||
                !Number.isSafeInteger(cantidad) ||
                cantidad <= 0
            ) {
                throw new Error(
                    `La cantidad del producto ${linea.productoId} debe ser un entero mayor que cero.`,
                );
            }

            return {
                productoId: linea.productoId,
                cantidadRecibida: cantidad,
            };
        });

    if (detalles.length === 0) {
        throw new Error(
            "Ingresa una cantidad recibida en al menos una línea.",
        );
    }

    let respuesta: Response;

    try {
        respuesta = await fetch(
            `${API_RECEPCIONES}/orden/${datos.idOrden}/entregas`,
            {
                method: "POST",
                headers: {
                    Accept: "application/json",
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    fecha: datos.fecha,
                    documento: datos.documento.trim(),
                    almacen: datos.almacen.trim(),
                    observacion: datos.observacion.trim() || null,
                    detalles,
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

    if (esObjeto(resultado) && esEnteroNoNegativo(resultado.idRecepcion)) {
        return resultado.idRecepcion;
    }

    return null;
}

function FormularioRecepcion({
    seleccion,
    onMensaje,
    onRecargar,
}: {
    seleccion: OrdenDisponibleRecepcion;
    onMensaje: (mensaje: string) => void;
    onRecargar: () => void;
}) {
    const [fecha, setFecha] = useState(fechaHoy);
    const [documento, setDocumento] = useState("");
    const [almacen, setAlmacen] = useState("");
    const [observacion, setObservacion] = useState("");
    const [cantidades, setCantidades] = useState<Record<number, string>>({});
    const [error, setError] = useState("");
    const [guardando, setGuardando] = useState(false);

    async function guardar(evento: FormEvent<HTMLFormElement>) {
        evento.preventDefault();
        setError("");
        onMensaje("");

        if (guardando) {
            return;
        }

        setGuardando(true);

        try {
            const idRecepcion = await enviarRegistroRecepcion({
                idOrden: seleccion.idOrden,
                fecha,
                documento,
                almacen,
                observacion,
                detalles: seleccion.lineas.map(linea => ({
                    productoId: linea.productoId,
                    cantidad: cantidades[linea.productoId] ?? "",
                })),
            });

            onMensaje(
                idRecepcion !== null
                    ? `Recepción ${idRecepcion} de ${seleccion.numero} registrada. Quedó pendiente de inspección.`
                    : `Recepción de ${seleccion.numero} registrada. Quedó pendiente de inspección.`,
            );

            setDocumento("");
            setAlmacen("");
            setObservacion("");
            setCantidades({});
            onRecargar();
        } catch (fallo) {
            setError(
                fallo instanceof Error
                    ? fallo.message
                    : "No se pudo registrar la recepción.",
            );
        } finally {
            setGuardando(false);
        }
    }

    return (
        <form
            className="ordenes-compra__tarjeta"
            onSubmit={guardar}
            noValidate
        >
            <h2>Entrega de la orden {seleccion.numero}</h2>

            <label className="ordenes-compra__campo">
                Fecha de recepción
                <input
                    type="date"
                    value={fecha}
                    onChange={evento => setFecha(evento.target.value)}
                    required
                />
            </label>

            <label className="ordenes-compra__campo">
                Número de documento
                <input
                    type="text"
                    value={documento}
                    onChange={evento => setDocumento(evento.target.value)}
                    placeholder="Ej. REM-001"
                    maxLength={100}
                    required
                />
            </label>

            <label className="ordenes-compra__campo">
                Almacén
                <input
                    type="text"
                    value={almacen}
                    onChange={evento => setAlmacen(evento.target.value)}
                    placeholder="Ej. Almacén central"
                    maxLength={100}
                    required
                />
            </label>

            <label className="ordenes-compra__campo">
                Observación
                <textarea
                    value={observacion}
                    onChange={evento => setObservacion(evento.target.value)}
                    placeholder="Opcional"
                    maxLength={500}
                />
            </label>

            <p>
                El servicio valida las cantidades disponibles y las
                recepciones que siguen en inspección al guardar.
            </p>

            {seleccion.lineas.map(linea => (
                <label
                    key={linea.idDetalle}
                    className="ordenes-compra__campo"
                >
                    <span>
                        Línea {linea.idDetalle} · {linea.producto}
                    </span>
                    <span>
                        Ordenadas: {linea.cantidadOrdenada} · Aceptadas:{" "}
                        {linea.cantidadAceptada}
                    </span>
                    <input
                        type="number"
                        min="1"
                        step="1"
                        placeholder="Cantidad recibida"
                        value={cantidades[linea.productoId] ?? ""}
                        onChange={evento => {
                            const valor = evento.target.value;

                            setCantidades(actuales => ({
                                ...actuales,
                                [linea.productoId]: valor,
                            }));
                        }}
                    />
                </label>
            ))}

            {error && (
                <p className="ordenes-compra__error" role="alert">
                    {error}
                </p>
            )}

            <button type="submit" disabled={guardando}>
                {guardando ? "Registrando…" : "Registrar recepción"}
            </button>
        </form>
    );
}

export default function ServicioRecepcionControl({
    puedeConsultar = false,
    onSolicitarLogin,
}: {
    puedeConsultar?: boolean;
    onSolicitarLogin?: () => void;
}) {
    const compras = useRequisiciones();

    const [opcionActiva, setOpcionActiva] = useState(() => {
        const guardada = Number(
            sessionStorage.getItem("recepcion-control-opcion"),
        );

        return Number.isInteger(guardada) &&
            guardada >= 0 &&
            guardada < opciones.length
            ? guardada
            : 0;
    });

    const [menuAbierto, setMenuAbierto] = useState(true);
    const [idOrden, setIdOrden] = useState("");
    const [mensaje, setMensaje] = useState("");
    const [ordenesApi, setOrdenesApi] = useState<
        OrdenDisponibleRecepcion[]
    >([]);
    const [cargandoOrdenes, setCargandoOrdenes] = useState(true);
    const [errorOrdenes, setErrorOrdenes] = useState("");
    const [recargaOrdenes, setRecargaOrdenes] = useState(0);

    useEffect(() => {
        let cancelado = false;

        setCargandoOrdenes(true);
        setErrorOrdenes("");

        consultarOrdenesParaRecepcion()
            .then(resultado => {
                if (!cancelado) {
                    setOrdenesApi(resultado);
                }
            })
            .catch(fallo => {
                if (!cancelado) {
                    setErrorOrdenes(
                        fallo instanceof Error
                            ? fallo.message
                            : "No se pudieron consultar las órdenes disponibles.",
                    );
                }
            })
            .finally(() => {
                if (!cancelado) {
                    setCargandoOrdenes(false);
                }
            });

        return () => {
            cancelado = true;
        };
    }, [recargaOrdenes]);

    function elegirOpcion(indice: number) {
        setOpcionActiva(indice);
        sessionStorage.setItem(
            "recepcion-control-opcion",
            String(indice),
        );
    }

    const seleccion = ordenesApi.find(
        item => String(item.idOrden) === idOrden,
    );

    return (
        <div className="requisiciones-container">
            <MenuLateral
                titulo="Recepción y Control"
                opciones={opciones}
                opcionActiva={opcionActiva}
                abierto={menuAbierto}
                onAbrirCerrar={() =>
                    setMenuAbierto(actual => !actual)
                }
                onElegir={elegirOpcion}
            />

            <section className="requisiciones-contenido ordenes-compra recepcion-control">
                <header className="requisiciones-header">
                    <p className="requisiciones-subtitulo">
                        Recepción y Control
                    </p>
                    <h1 className="requisiciones-titulo">
                        {opciones[opcionActiva]}
                    </h1>
                </header>

                {opcionActiva !== 0 && compras.errorCarga ? (
                    <p className="ordenes-compra__error" role="alert">
                        {compras.errorCarga}
                    </p>
                ) : opcionActiva === 0 ? (
                    <>
                        {mensaje && (
                            <p
                                className="ordenes-compra__exito"
                                role="status"
                            >
                                {mensaje}
                            </p>
                        )}

                        {cargandoOrdenes ? (
                            <p role="status">
                                Consultando órdenes aceptadas…
                            </p>
                        ) : errorOrdenes ? (
                            <div
                                className="ordenes-compra__error"
                                role="alert"
                            >
                                <p>{errorOrdenes}</p>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setRecargaOrdenes(
                                            actual => actual + 1,
                                        )
                                    }
                                >
                                    Reintentar consulta
                                </button>
                            </div>
                        ) : ordenesApi.length === 0 ? (
                            <p>
                                No hay órdenes aceptadas por el proveedor
                                disponibles para recepción.
                            </p>
                        ) : (
                            <label className="ordenes-compra__campo">
                                Orden de compra
                                <select
                                    value={idOrden}
                                    onChange={evento => {
                                        setIdOrden(evento.target.value);
                                        setMensaje("");
                                    }}
                                >
                                    <option value="">
                                        Selecciona una orden
                                    </option>

                                    {ordenesApi.map(orden => (
                                        <option
                                            key={orden.idOrden}
                                            value={orden.idOrden}
                                        >
                                            {orden.numero} · {orden.estado}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        )}

                        {seleccion && (
                            <FormularioRecepcion
                                key={seleccion.idOrden}
                                seleccion={seleccion}
                                onMensaje={setMensaje}
                                onRecargar={() =>
                                    setRecargaOrdenes(
                                        actual => actual + 1,
                                    )
                                }
                            />
                        )}
                    </>
                ) : opcionActiva === 1 ? (
                    <HistorialRecepciones
                        puedeConsultar={puedeConsultar}
                        ordenes={compras.ordenes}
                        ofertas={compras.ofertas}
                        recepciones={compras.recepcionesRegistradas}
                        validadas={compras.recepcionesValidadas}
                        inspecciones={compras.inspeccionesCalidad}
                        onRegistrarInspeccion={(datos: DatosInspeccionCalidad) =>
                            registrarInspeccionCalidad(datos)
                        }
                        onSolicitarLogin={onSolicitarLogin}
                    />
                ) : opcionActiva === 2 ? (
                    <RevisionFinalRecepcion
                        recepciones={compras.recepcionesRegistradas}
                        ordenes={compras.ordenes}
                        recepcionesValidadas={compras.recepcionesValidadas}
                        onConfirmar={confirmarRecepcion}
                    />
                ) : opcionActiva === 3 ? (
                    <DevolucionesRecepcion />
                ) : (
                    <DisponibilidadDespacho />
                )}
            </section>
        </div>
    );
}