import { useEffect, useState } from "react";
import { useRequisiciones } from "../requisicionesCotizaciones/useRequisiciones";
import {
    calcularSaldosEntrega,
    cargarRecepcionDeEjemplo,
    esOrdenDeEjemplo,
} from "./utilidadesSeguimientoEntregas";
import { consultarCantidadesAutorizadas } from "../servicioRecepcionControl/servicioConsultaValidaciones";

import CierreOrden, { VistaPreviaCierreOrden } from "./CierreOrden";

interface SaldoLineaSeguimiento {
    idDetalle: number;
    producto: string;
    ordenadas: number;
    aceptadas: number;
    rechazadas: number;
    pendientes: number;
}

interface OrdenSeguimientoApi {
    idOrden: number;
    numero: string;
    estado: string;
    lineas: SaldoLineaSeguimiento[];
}

const API_ORDENES =
    "http://localhost:8083/api/ordenes-compra";

function esObjeto(
    valor: unknown,
): valor is Record<string, unknown> {
    return (
        typeof valor === "object" &&
        valor !== null &&
        !Array.isArray(valor)
    );
}

async function consultarSeguimientoApi(): Promise<
    OrdenSeguimientoApi[]
> {
    let respuestaLista: Response;

    try {
        respuestaLista = await fetch(
            `${API_ORDENES}/buscar?estado=APROBADA&page=0&size=100`,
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

    if (!respuestaLista.ok) {
        throw new Error(
            `La API de Órdenes respondió HTTP ${respuestaLista.status} al consultar las órdenes.`,
        );
    }

    let pagina: unknown;

    try {
        pagina = await respuestaLista.json();
    } catch (fallo) {
        throw new Error(
            "La API de Órdenes devolvió una lista con formato no válido.",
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
                typeof resumen.estado !== "string"
            ) {
                throw new Error(
                    "La API devolvió una orden con formato no válido.",
                );
            }

            const idOrden = resumen.idOrden;
            let respuestaSaldos: Response;

            try {
                respuestaSaldos = await fetch(
                    `${API_ORDENES}/${encodeURIComponent(idOrden)}/saldos`,
                    {
                        method: "GET",
                        headers: {
                            Accept: "application/json",
                        },
                    },
                );
            } catch (fallo) {
                throw new Error(
                    `No se pudieron consultar los saldos de la orden ${idOrden}.`,
                    { cause: fallo },
                );
            }

            if (!respuestaSaldos.ok) {
                throw new Error(
                    `La consulta de saldos para la orden ${idOrden} respondió HTTP ${respuestaSaldos.status}.`,
                );
            }

            let datosSaldos: unknown;

            try {
                datosSaldos = await respuestaSaldos.json();
            } catch (fallo) {
                throw new Error(
                    `Los saldos de la orden ${idOrden} tienen formato no válido.`,
                    { cause: fallo },
                );
            }

            if (
                !esObjeto(datosSaldos) ||
                datosSaldos.idOrden !== idOrden ||
                !Array.isArray(datosSaldos.detalles)
            ) {
                throw new Error(
                    `La API devolvió saldos no válidos para la orden ${idOrden}.`,
                );
            }

            const lineas: SaldoLineaSeguimiento[] =
                datosSaldos.detalles.map((detalle: unknown) => {
                    if (
                        !esObjeto(detalle) ||
                        typeof detalle.idDetalle !== "number" ||
                        !Number.isSafeInteger(detalle.idDetalle) ||
                        detalle.idDetalle <= 0 ||
                        typeof detalle.productoId !== "number" ||
                        !Number.isSafeInteger(detalle.productoId) ||
                        detalle.productoId <= 0 ||
                        typeof detalle.cantidadOrdenada !== "number" ||
                        !Number.isSafeInteger(detalle.cantidadOrdenada) ||
                        detalle.cantidadOrdenada < 0 ||
                        typeof detalle.cantidadAceptada !== "number" ||
                        !Number.isSafeInteger(detalle.cantidadAceptada) ||
                        detalle.cantidadAceptada < 0 ||
                        typeof detalle.cantidadPendiente !== "number" ||
                        !Number.isSafeInteger(detalle.cantidadPendiente) ||
                        detalle.cantidadPendiente < 0
                    ) {
                        throw new Error(
                            `Una línea de saldo de la orden ${idOrden} no es válida.`,
                        );
                    }

                    return {
                        idDetalle: detalle.idDetalle,
                        producto: `Producto ${detalle.productoId}`,
                        ordenadas: detalle.cantidadOrdenada,
                        aceptadas: detalle.cantidadAceptada,
                        rechazadas: 0,
                        pendientes: detalle.cantidadPendiente,
                    };
                });

            return {
                idOrden,
                numero: resumen.numero,
                estado:
                    resumen.estado.toUpperCase() === "APROBADA"
                        ? "Confirmada"
                        : resumen.estado,
                lineas,
            };
        }),
    );
}

export default function SeguimientoEntregas() {
    const { ordenes, recepcionesValidadas } = useRequisiciones();
    const [ordenesApi, setOrdenesApi] = useState<
        OrdenSeguimientoApi[] | null
    >(null);
    const [cargando, setCargando] = useState(true);
    const [errorApi, setErrorApi] = useState("");
    const [recarga, setRecarga] = useState(0);
    const [idOrden, setIdOrden] = useState("");
    const [soloPendientes, setSoloPendientes] = useState(true);
    const [error, setError] = useState("");

    useEffect(() => {
        let cancelado = false;

        setCargando(true);
        setErrorApi("");

        consultarSeguimientoApi()
            .then(resultado => {
                if (!cancelado) {
                    setOrdenesApi(resultado);
                }
            })
            .catch(fallo => {
                if (!cancelado) {
                    setErrorApi(
                        fallo instanceof Error
                            ? fallo.message
                            : "No se pudo consultar el seguimiento de entregas.",
                    );
                }
            })
            .finally(() => {
                if (!cancelado) {
                    setCargando(false);
                }
            });

        return () => {
            cancelado = true;
        };
    }, [recarga]);

    const ordenesLocales: OrdenSeguimientoApi[] = ordenes.map(
        orden => {
            const recepcionesLocales = recepcionesValidadas.filter(
                item =>
                    item.idOrden === orden.idOrden &&
                    item.estado === "Validada",
            );

            return {
                idOrden: orden.idOrden,
                numero: orden.numero,
                estado: orden.estado,
                lineas: calcularSaldosEntrega(
                    orden,
                    recepcionesLocales,
                ).map(linea => ({
                    ...linea,
                    rechazadas: recepcionesLocales.reduce(
                        (total, recepcion) =>
                            total +
                            recepcion.detalles
                                .filter(
                                    detalle =>
                                        detalle.idDetalleOrden ===
                                        linea.idDetalle,
                                )
                                .reduce(
                                    (subtotal, detalle) =>
                                        subtotal +
                                        detalle.cantidadRecibida -
                                        detalle.cantidadAceptada,
                                    0,
                                ),
                        0,
                    ),
                })),
            };
        },
    );

    const ordenesDisponibles = ordenesApi ?? ordenesLocales;

    const orden = ordenesDisponibles.find(
        item => String(item.idOrden) === idOrden,
    );

    const ordenLocal = ordenes.find(
        item => item.idOrden === orden?.idOrden,
    );

    const recepcionesLocales = ordenLocal
        ? recepcionesValidadas.filter(
            item =>
                item.idOrden === ordenLocal.idOrden &&
                item.estado === "Validada",
        )
        : [];

    const cantidadesAutorizadas = orden
        ? consultarCantidadesAutorizadas(orden.idOrden)
        : [];

    const cantidadesPorLinea = new Map<
        number,
        {
            recibidas: number;
            rechazadas: number;
            autorizadas: number;
        }
    >();

    for (const detalle of cantidadesAutorizadas) {
        const acumuladas = cantidadesPorLinea.get(
            detalle.idDetalleOrden,
        ) ?? {
            recibidas: 0,
            rechazadas: 0,
            autorizadas: 0,
        };

        cantidadesPorLinea.set(detalle.idDetalleOrden, {
            recibidas:
                acumuladas.recibidas +
                detalle.cantidadRecibida,
            rechazadas:
                acumuladas.rechazadas +
                detalle.cantidadRechazada,
            autorizadas:
                acumuladas.autorizadas +
                detalle.cantidadAutorizada,
        });
    }

    const lineas = orden?.lineas ?? [];

    const visibles = soloPendientes
        ? lineas.filter(
            linea =>
                linea.pendientes > 0 ||
                linea.aceptadas > 0 ||
                cantidadesPorLinea.has(linea.idDetalle),
        )
        : lineas;

    function cargarEjemplo(id: number) {
        setError("");

        try {
            cargarRecepcionDeEjemplo(id);
        } catch (fallo) {
            setError(
                fallo instanceof Error
                    ? fallo.message
                    : "No se pudo cargar el ejemplo.",
            );
        }
    }

    if (cargando && ordenesApi === null) {
        return (
            <section className="ordenes-compra__tarjeta">
                <h2>Seguimiento de entregas y cantidades autorizadas</h2>
                <p role="status">Consultando órdenes y saldos…</p>
            </section>
        );
    }

    return (
        <section className="ordenes-compra__tarjeta">
            <h2>Seguimiento de entregas y cantidades autorizadas</h2>

            {import.meta.env.DEV && <VistaPreviaCierreOrden />}

            {errorApi && (
                <div className="ordenes-compra__error" role="alert">
                    <p>{errorApi}</p>
                    <button
                        type="button"
                        onClick={() =>
                            setRecarga(actual => actual + 1)
                        }
                    >
                        Reintentar consulta
                    </button>
                </div>
            )}

            {ordenesDisponibles.length === 0 ? (
                <p>Todavía no hay órdenes aprobadas disponibles.</p>
            ) : (
                <label className="ordenes-compra__campo">
                    Orden de compra
                    <select
                        value={idOrden}
                        onChange={evento => {
                            setIdOrden(evento.target.value);
                            setError("");
                        }}
                    >
                        <option value="">Selecciona una orden</option>

                        {ordenesDisponibles.map(item => (
                            <option
                                key={item.idOrden}
                                value={item.idOrden}
                            >
                                {item.numero} · {item.estado}
                            </option>
                        ))}
                    </select>
                </label>
            )}

            {orden && (
                <>
                    <CierreOrden
                        key={orden.idOrden}
                        orden={orden}
                        saldos={lineas}
                    />

                    {lineas.length > 0 &&
                        lineas.every(linea => linea.aceptadas === 0) && (
                            <p>
                                Recepción todavía no reporta cantidades
                                aceptadas para esta orden.
                            </p>
                        )}

                    {!ordenesApi &&
                        import.meta.env.DEV &&
                        ordenLocal &&
                        recepcionesLocales.length === 0 &&
                        esOrdenDeEjemplo(orden.idOrden) && (
                            <button
                                type="button"
                                onClick={() => cargarEjemplo(orden.idOrden)}
                            >
                                Cargar recepción de prueba
                            </button>
                        )}

                    {!ordenesApi &&
                        recepcionesLocales.some(item => item.esEjemplo) && (
                            <p>Esta orden incluye una recepción de prueba.</p>
                        )}

                    {error && (
                        <p
                            className="ordenes-compra__error"
                            role="alert"
                        >
                            {error}
                        </p>
                    )}

                    <label className="ordenes-compra__campo">
                        Mostrar líneas
                        <select
                            value={
                                soloPendientes
                                    ? "pendientes"
                                    : "todas"
                            }
                            onChange={evento =>
                                setSoloPendientes(
                                    evento.target.value ===
                                        "pendientes",
                                )
                            }
                        >
                            <option value="pendientes">
                                Pendientes o con recepciones validadas
                            </option>
                            <option value="todas">
                                Todas las líneas
                            </option>
                        </select>
                    </label>

                    {visibles.length === 0 ? (
                        <p>No hay líneas para el filtro seleccionado.</p>
                    ) : (
                        <div className="ordenes-compra__tabla">
                            <table>
                                <thead>
                                    <tr>
                                        <th scope="col">Línea</th>
                                        <th scope="col">Producto</th>
                                        <th scope="col">Ordenadas</th>
                                        <th scope="col">Recibidas</th>
                                        <th scope="col">Aceptadas</th>
                                        <th scope="col">Rechazadas</th>
                                        <th scope="col">Autorizadas</th>
                                        <th scope="col">Pendientes</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {visibles.map(linea => {
                                        const cantidades =
                                            cantidadesPorLinea.get(
                                                linea.idDetalle,
                                            );

                                        return (
                                            <tr key={linea.idDetalle}>
                                                <td>{linea.idDetalle}</td>
                                                <td>{linea.producto}</td>
                                                <td>{linea.ordenadas}</td>
                                                <td>
                                                    {cantidades?.recibidas ?? 0}
                                                </td>
                                                <td>{linea.aceptadas}</td>
                                                <td>
                                                    {cantidades?.rechazadas ??
                                                        linea.rechazadas}
                                                </td>
                                                <td>
                                                    {cantidades?.autorizadas ?? 0}
                                                </td>
                                                <td>
                                                    <strong>
                                                        {linea.pendientes}
                                                    </strong>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    )}
                </>
            )}
        </section>
    );
}