import { useEffect, useState } from "react";
import type { OfertaProveedor } from "../requisicionesCotizaciones/tipos";
import type {
    OrdenCompra,
    RecepcionValidada,
} from "../servicioOrdenesCompra/tipos";
import CostoTransporteRecepcion from "./CostoTransporteRecepcion";
import ConciliacionRecepcion from "./ConciliacionRecepcion";
import EditorRecepcion from "./EditorRecepcion";
import InspeccionCalidadRecepcion from "./InspeccionCalidadRecepcion";
import ResumenCantidadesRecepcion from "./ResumenCantidadesRecepcion";
import type {
    CostoTransporte,
    EstadoRecepcion,
    RecepcionRegistrada,
} from "./tiposRecepcion";
import type {
    DatosInspeccionCalidad,
    InspeccionCalidadRecepcion as DatosInspeccion,
} from "./tiposInspeccion";

const API_RECEPCIONES = "http://localhost:8084/api/recepciones";
const API_ORDENES = "http://localhost:8083/api/ordenes-compra";

interface Props {
    puedeConsultar: boolean;
    onSolicitarLogin?: () => void;
    ordenes: readonly OrdenCompra[];
    ofertas: readonly OfertaProveedor[];
    recepciones: readonly RecepcionRegistrada[];
    validadas: readonly RecepcionValidada[];
    inspecciones: readonly DatosInspeccion[];
    onRegistrarInspeccion: (datos: DatosInspeccionCalidad) => void;
}

interface Filtros {
    orden: string;
    proveedor: string;
    fecha: string;
}

interface GrupoRecepciones {
    numeroOrden: string;
    orden?: OrdenCompra;
    proveedor: string;
    recepciones: RecepcionRegistrada[];
}

interface DetalleRecepcionApi {
    idDetalle: number;
    productoId: number;
    cantidadRecibida: number;
    cantidadAceptada: number | null;
}

interface RecepcionApi {
    idRecepcion: number;
    idOrden: number;
    fecha: string;
    documento: string | null;
    almacen: string | null;
    estado: string | null;
    observacion: string | null;
    responsableCorreccion: string | null;
    fechaCorreccion: string | null;
    costoTransporte: number | null;
    conceptoTransporte: string | null;
    comprobanteTransporte: string | null;
    inspeccionIniciada: boolean;
    detalles: DetalleRecepcionApi[];
}

interface DetalleOrdenApi {
    idDetalle: number;
    productoId: number;
    cantidad: number;
}

interface OrdenApi {
    idOrden: number;
    numero: string;
    idOferta: number | null;
    proveedorId: number | null;
    estado: string;
    detalles: DetalleOrdenApi[];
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

function normalizar(texto: string) {
    return texto
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

function mapearEstado(estado: string | null): EstadoRecepcion {
    const normalizado = (estado ?? "")
        .trim()
        .toUpperCase()
        .replace(/Á/g, "A")
        .replace(/É/g, "E")
        .replace(/Í/g, "I")
        .replace(/Ó/g, "O")
        .replace(/Ú/g, "U");

    if (
        normalizado === "EN_INSPECCION" ||
        normalizado === "EN INSPECCION"
    ) {
        return "En inspección";
    }

    if (
        normalizado === "AUTORIZADA" ||
        normalizado === "VALIDADA"
    ) {
        return "Validada";
    }

    if (
        normalizado === "ANULADA" ||
        normalizado === "CANCELADA"
    ) {
        return "Anulada";
    }

    if (
        normalizado === "RECHAZADA" ||
        normalizado === "RECHAZADO"
    ) {
        return "Rechazada";
    }

    if (normalizado === "RECHAZADO_DESPACHO") {
        return "Rechazado por despacho";
    }

    return "Pendiente de inspección";
}

function mapearCostoTransporte(
    recepcion: RecepcionApi,
): CostoTransporte | undefined {
    if (recepcion.costoTransporte == null) {
        return undefined;
    }

    return {
        importeCentavos: Math.round(
            recepcion.costoTransporte * 100,
        ),
        concepto: recepcion.conceptoTransporte ?? "",
        comprobante: recepcion.comprobanteTransporte ?? "",
    };
}

function mapearRecepcionApi(
    recepcion: RecepcionApi,
    ordenesPorId: Map<number, OrdenCompra>,
): RecepcionRegistrada {
    const orden = ordenesPorId.get(recepcion.idOrden);

    return {
        idRecepcion: recepcion.idRecepcion,
        idOrden: recepcion.idOrden,
        fecha: recepcion.fecha,
        documento: recepcion.documento ?? "",
        almacen: recepcion.almacen ?? "",
        estado: mapearEstado(recepcion.estado),
        observacion: recepcion.observacion ?? "",
        responsableCorreccion:
            recepcion.responsableCorreccion ?? undefined,
        fechaCorreccion:
            recepcion.fechaCorreccion ?? undefined,
        inspeccionIniciada: recepcion.inspeccionIniciada,
        costoTransporte: mapearCostoTransporte(recepcion),
        detalles: recepcion.detalles.map(detalle => {
            const detalleOrden = orden?.detalles.find(
                linea =>
                    linea.producto.idProducto === detalle.productoId,
            );

            return {
                idDetalleOrden:
                    detalleOrden?.idDetalle ?? detalle.idDetalle,
                idDetalleRecepcion: detalle.idDetalle,
                productoId: detalle.productoId,
                cantidadRecibida: detalle.cantidadRecibida,
            };
        }),
    };
}

function crearOrdenFrontend(
    ordenApi: OrdenApi,
    ordenLocal: OrdenCompra | undefined,
): OrdenCompra {
    const detalles = ordenApi.detalles.map(detalleApi => {
        const detalleLocal = ordenLocal?.detalles.find(
            linea =>
                linea.producto.idProducto === detalleApi.productoId,
        );

        return {
            idDetalle: detalleApi.idDetalle,
            producto: {
                idProducto: detalleApi.productoId,
                descripcion:
                    detalleLocal?.producto.descripcion ??
                    `Producto ${detalleApi.productoId}`,
            },
            cantidad: detalleApi.cantidad,
            compromisos: detalleLocal?.compromisos ?? [],
        };
    });

    return {
        ...ordenLocal,
        idOrden: ordenApi.idOrden,
        numero: ordenApi.numero,
        idOfertaOrigen:
            ordenApi.idOferta ?? ordenLocal?.idOfertaOrigen,
        estado: ordenApi.estado,
        detalles,
    } as OrdenCompra;
}

function buscarRecepciones(
    ordenes: readonly OrdenCompra[],
    ofertas: readonly OfertaProveedor[],
    recepciones: readonly RecepcionRegistrada[],
    proveedorIdPorOrden: Map<number, number>,
    filtros: Filtros,
) {
    const ordenPorId = new Map(
        ordenes.map(orden => [orden.idOrden, orden]),
    );

    const proveedorPorOferta = new Map(
        ofertas.map(oferta => [
            oferta.idOferta,
            oferta.proveedor,
        ]),
    );

    const grupos = new Map<number, GrupoRecepciones>();
    const filtroOrden = normalizar(filtros.orden);
    const filtroProveedor = normalizar(filtros.proveedor);

    const ordenadas = [...recepciones].sort(
        (a, b) =>
            b.fecha.localeCompare(a.fecha) ||
            b.idRecepcion - a.idRecepcion,
    );

    for (const recepcion of ordenadas) {
        const orden = ordenPorId.get(recepcion.idOrden);
        const numeroOrden =
            orden?.numero ?? `Orden #${recepcion.idOrden}`;

        const proveedorPorOfertaActual =
            orden?.idOfertaOrigen === undefined
                ? undefined
                : proveedorPorOferta.get(orden.idOfertaOrigen);

        const proveedorId =
            proveedorIdPorOrden.get(recepcion.idOrden);

        const nombreProveedor =
            proveedorPorOfertaActual?.razonSocial ??
            (proveedorId != null
                ? `Proveedor ${proveedorId}`
                : "Proveedor sin identificar");

        if (filtros.fecha && recepcion.fecha !== filtros.fecha) {
            continue;
        }

        if (
            filtroOrden &&
            !normalizar(numeroOrden).includes(filtroOrden) &&
            String(recepcion.idOrden) !== filtroOrden
        ) {
            continue;
        }

        if (
            filtroProveedor &&
            !normalizar(nombreProveedor).includes(filtroProveedor) &&
            (proveedorId == null ||
                !String(proveedorId).includes(filtroProveedor))
        ) {
            continue;
        }

        let grupo = grupos.get(recepcion.idOrden);

        if (!grupo) {
            grupo = {
                numeroOrden,
                orden,
                proveedor: nombreProveedor,
                recepciones: [],
            };

            grupos.set(recepcion.idOrden, grupo);
        }

        grupo.recepciones.push(recepcion);
    }

    return Array.from(grupos.entries());
}

export default function HistorialRecepciones(props: Props) {
    const [orden, setOrden] = useState("");
    const [proveedor, setProveedor] = useState("");
    const [fecha, setFecha] = useState("");
    const [recepcionesApi, setRecepcionesApi] = useState<
        RecepcionApi[]
    >([]);
    const [ordenesApi, setOrdenesApi] = useState<OrdenApi[]>([]);
    const [cargando, setCargando] = useState(false);
    const [errorApi, setErrorApi] = useState("");
    const [recarga, setRecarga] = useState(0);

    useEffect(() => {
        if (!props.puedeConsultar) {
            return;
        }

        let cancelado = false;

        async function cargar() {
            setCargando(true);
            setErrorApi("");

            try {
                const respuestaRecepciones = await fetch(
                    API_RECEPCIONES,
                    {
                        headers: {
                            Accept: "application/json",
                        },
                    },
                );

                const datosRecepciones =
                    await leerRespuesta(respuestaRecepciones);

                if (!respuestaRecepciones.ok) {
                    throw new Error(
                        `No se pudo cargar el historial: HTTP ${respuestaRecepciones.status}.`,
                    );
                }

                if (!Array.isArray(datosRecepciones)) {
                    throw new Error(
                        "El historial recibido tiene un formato no válido.",
                    );
                }

                const registros = datosRecepciones.filter(
                    (item): item is RecepcionApi =>
                        esObjeto(item) &&
                        typeof item.idRecepcion === "number" &&
                        typeof item.idOrden === "number" &&
                        typeof item.fecha === "string" &&
                        Array.isArray(item.detalles),
                );

                const idsOrden = Array.from(
                    new Set(registros.map(item => item.idOrden)),
                );

                const resultadosOrdenes = await Promise.all(
                    idsOrden.map(async idOrden => {
                        try {
                            const respuestaOrden = await fetch(
                                `${API_ORDENES}/${idOrden}`,
                                {
                                    headers: {
                                        Accept: "application/json",
                                    },
                                },
                            );

                            if (!respuestaOrden.ok) {
                                return null;
                            }

                            const datosOrden =
                                await leerRespuesta(respuestaOrden);

                            if (
                                !esObjeto(datosOrden) ||
                                typeof datosOrden.idOrden !== "number" ||
                                typeof datosOrden.numero !== "string" ||
                                !Array.isArray(datosOrden.detalles)
                            ) {
                                return null;
                            }

                            const detalles =
                                datosOrden.detalles.filter(
                                    (detalle): detalle is DetalleOrdenApi =>
                                        esObjeto(detalle) &&
                                        typeof detalle.idDetalle === "number" &&
                                        typeof detalle.productoId === "number" &&
                                        typeof detalle.cantidad === "number",
                                );

                            return {
                                idOrden: datosOrden.idOrden,
                                numero: datosOrden.numero,
                                idOferta:
                                    typeof datosOrden.idOferta === "number"
                                        ? datosOrden.idOferta
                                        : null,
                                proveedorId:
                                    typeof datosOrden.proveedorId === "number"
                                        ? datosOrden.proveedorId
                                        : null,
                                estado:
                                    typeof datosOrden.estado === "string"
                                        ? datosOrden.estado
                                        : "",
                                detalles,
                            } satisfies OrdenApi;
                        } catch {
                            return null;
                        }
                    }),
                );

                const ordenesValidas =
                    resultadosOrdenes.filter(
                        (item): item is OrdenApi => item !== null,
                    );

                if (!cancelado) {
                    setRecepcionesApi(registros);
                    setOrdenesApi(ordenesValidas);
                }
            } catch (fallo) {
                if (!cancelado) {
                    setErrorApi(
                        fallo instanceof Error
                            ? fallo.message
                            : "No se pudo consultar el historial de recepciones.",
                    );
                }
            } finally {
                if (!cancelado) {
                    setCargando(false);
                }
            }
        }

        void cargar();

        return () => {
            cancelado = true;
        };
    }, [props.puedeConsultar, recarga]);

    if (!props.puedeConsultar) {
        return (
            <section className="ordenes-compra__tarjeta">
                <p>
                    Inicia sesión para consultar el historial de recepciones.
                </p>
                {props.onSolicitarLogin && (
                    <button
                        type="button"
                        onClick={props.onSolicitarLogin}
                    >
                        Iniciar sesión y volver al historial
                    </button>
                )}
            </section>
        );
    }

    const ordenLocalPorId = new Map(
        props.ordenes.map(item => [item.idOrden, item]),
    );

    const ordenesCombinadas = new Map<number, OrdenCompra>(
        props.ordenes.map(item => [item.idOrden, item]),
    );

    const proveedorIdPorOrden = new Map<number, number>();

    for (const ordenApi of ordenesApi) {
        const ordenCombinada = crearOrdenFrontend(
            ordenApi,
            ordenLocalPorId.get(ordenApi.idOrden),
        );

        ordenesCombinadas.set(ordenApi.idOrden, ordenCombinada);

        if (ordenApi.proveedorId != null) {
            proveedorIdPorOrden.set(
                ordenApi.idOrden,
                ordenApi.proveedorId,
            );
        }
    }

    const ordenesParaHistorial = Array.from(
        ordenesCombinadas.values(),
    );

    const ordenPorId = new Map(
        ordenesParaHistorial.map(item => [item.idOrden, item]),
    );

    const registrosApi = recepcionesApi.map(recepcion =>
        mapearRecepcionApi(recepcion, ordenPorId),
    );

    const idsApi = new Set(
        registrosApi.map(recepcion => recepcion.idRecepcion),
    );

    const recepciones = [
        ...props.recepciones.filter(
            recepcion => !idsApi.has(recepcion.idRecepcion),
        ),
        ...registrosApi,
    ];

    const grupos = buscarRecepciones(
        ordenesParaHistorial,
        props.ofertas,
        recepciones,
        proveedorIdPorOrden,
        { orden, proveedor, fecha },
    );

    const idsValidados = new Set(
        props.validadas
            .filter(recepcion => recepcion.estado === "Validada")
            .map(
                recepcion =>
                    `${recepcion.idOrden}:${recepcion.idRecepcion}`,
            ),
    );

    return (
        <section className="ordenes-compra__tarjeta">
            <h2>Historial de entregas</h2>

            {cargando && (
                <p role="status">
                    Consultando recepciones y órdenes…
                </p>
            )}

            {errorApi && (
                <div
                    className="ordenes-compra__error"
                    role="alert"
                >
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

            <div className="ordenes-compra__fila">
                <label className="ordenes-compra__campo">
                    Orden de compra
                    <input
                        type="search"
                        value={orden}
                        onChange={evento =>
                            setOrden(evento.target.value)
                        }
                        placeholder="Número o ID de orden"
                    />
                </label>

                <label className="ordenes-compra__campo">
                    Proveedor
                    <input
                        type="search"
                        value={proveedor}
                        onChange={evento =>
                            setProveedor(evento.target.value)
                        }
                        placeholder="Razón social o ID"
                    />
                </label>
            </div>

            <label className="ordenes-compra__campo">
                Fecha de recepción
                <input
                    type="date"
                    value={fecha}
                    onChange={evento =>
                        setFecha(evento.target.value)
                    }
                />
            </label>

            {grupos.length === 0 && !cargando && (
                <p role="status">
                    {recepciones.length === 0
                        ? "Todavía no hay recepciones registradas."
                        : "No hay recepciones que coincidan con los filtros."}
                </p>
            )}

            {grupos.map(([idOrden, grupo]) => (
                <section
                    key={idOrden}
                    className="ordenes-compra__tarjeta"
                >
                    <h3>
                        {grupo.numeroOrden} · {grupo.proveedor}
                    </h3>

                    {grupo.recepciones.map(recepcion => {
                        const inspeccion = props.inspecciones.find(
                            item =>
                                item.idRecepcion === recepcion.idRecepcion &&
                                item.idOrden === recepcion.idOrden,
                        );

                        const validacion = props.validadas.find(
                            item =>
                                item.idRecepcion === recepcion.idRecepcion &&
                                item.idOrden === recepcion.idOrden &&
                                item.estado === "Validada",
                        );

                        const estado = validacion
                            ? "Validada"
                            : inspeccion
                              ? "Inspeccionada"
                              : recepcion.estado;

                        return (
                            <details key={recepcion.idRecepcion}>
                                <summary>
                                    {recepcion.documento} · {recepcion.fecha} · {estado}
                                </summary>

                                <p>
                                    <strong>Documento de entrega:</strong>{" "}
                                    {recepcion.documento}
                                </p>

                                {recepcion.almacen && (
                                    <p>
                                        <strong>Almacén:</strong>{" "}
                                        {recepcion.almacen}
                                    </p>
                                )}

                                {recepcion.observacion && (
                                    <p>
                                        <strong>Observación:</strong>{" "}
                                        {recepcion.observacion}
                                    </p>
                                )}

                                {(inspeccion ||
                                    (!idsValidados.has(
                                        `${recepcion.idOrden}:${recepcion.idRecepcion}`,
                                    ) &&
                                        (recepcion.estado ===
                                            "Pendiente de inspección" ||
                                            recepcion.estado ===
                                                "En inspección"))) && (
                                    <InspeccionCalidadRecepcion
                                        idRecepcion={recepcion.idRecepcion}
                                        detallesRecibidos={recepcion.detalles}
                                        orden={grupo.orden}
                                        inspeccion={inspeccion}
                                        onRegistrar={props.onRegistrarInspeccion}
                                    />
                                )}

                                <ResumenCantidadesRecepcion
                                    recepcion={recepcion}
                                    validadas={props.validadas}
                                />

                                {inspeccion && (
                                    <ConciliacionRecepcion
                                        recepcion={recepcion}
                                        inspeccion={inspeccion}
                                        validacion={validacion}
                                    />
                                )}

                                <EditorRecepcion
                                    recepcion={recepcion}
                                    orden={grupo.orden}
                                    recepcionesValidadas={props.validadas}
                                    inspeccionRegistrada={
                                        Boolean(inspeccion) ||
                                        recepcion.inspeccionIniciada === true
                                    }
                                    onActualizada={() =>
                                        setRecarga(actual => actual + 1)
                                    }
                                />

                                <CostoTransporteRecepcion
                                    recepcion={recepcion}
                                    recepcionesValidadas={props.validadas}
                                />
                            </details>
                        );
                    })}
                </section>
            ))}
        </section>
    );
}