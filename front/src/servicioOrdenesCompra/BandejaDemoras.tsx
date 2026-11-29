// natalia: scrum 526

import { useEffect, useState } from "react";
import { useRequisiciones } from "../requisicionesCotizaciones/useRequisiciones";
import { calcularDemoras } from "./calcularDemoras";
import type { DemoraEntrega } from "./calcularDemoras";
import { fechaHoy } from "./compromisosEntrega";

interface Props {
    onVerCompromiso: (demora: DemoraEntrega) => void;
}

interface DemoraApi {
    idOrden: number;
    numeroOrden: string;
    proveedorId: number;
    idDetalle: number;
    idCompromiso: number;
    productoId: number;
    fechaComprometida: string;
    cantidadPendiente: number;
}

const API_VENCIDOS =
    "http://localhost:8083/api/compromisos-entrega/vencidos";

function esObjeto(
    valor: unknown,
): valor is Record<string, unknown> {
    return (
        typeof valor === "object" &&
        valor !== null &&
        !Array.isArray(valor)
    );
}

function esDemoraApi(valor: unknown): valor is DemoraApi {
    return (
        esObjeto(valor) &&
        typeof valor.idOrden === "number" &&
        Number.isSafeInteger(valor.idOrden) &&
        valor.idOrden > 0 &&
        typeof valor.numeroOrden === "string" &&
        typeof valor.proveedorId === "number" &&
        Number.isSafeInteger(valor.proveedorId) &&
        valor.proveedorId > 0 &&
        typeof valor.idDetalle === "number" &&
        Number.isSafeInteger(valor.idDetalle) &&
        valor.idDetalle > 0 &&
        typeof valor.idCompromiso === "number" &&
        Number.isSafeInteger(valor.idCompromiso) &&
        valor.idCompromiso > 0 &&
        typeof valor.productoId === "number" &&
        Number.isSafeInteger(valor.productoId) &&
        valor.productoId > 0 &&
        typeof valor.fechaComprometida === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(valor.fechaComprometida) &&
        typeof valor.cantidadPendiente === "number" &&
        Number.isSafeInteger(valor.cantidadPendiente) &&
        valor.cantidadPendiente > 0
    );
}

export default function BandejaDemoras({
    onVerCompromiso,
}: Props) {
    const { ordenes, ofertas, recepcionesValidadas } =
        useRequisiciones();

    const [fechaPrueba, setFechaPrueba] = useState("");
    const [demorasApi, setDemorasApi] = useState<DemoraApi[]>([]);
    const [cargando, setCargando] = useState(false);
    const [errorApi, setErrorApi] = useState("");
    const [recarga, setRecarga] = useState(0);

    const hoy = fechaHoy();
    const modoPrueba =
        import.meta.env.DEV && fechaPrueba.length > 0;
    const fechaConsulta = modoPrueba ? fechaPrueba : hoy;

    useEffect(() => {
        let cancelado = false;

        if (modoPrueba) {
            setDemorasApi([]);
            setErrorApi("");
            setCargando(false);

            return () => {
                cancelado = true;
            };
        }

        setCargando(true);
        setErrorApi("");

        fetch(API_VENCIDOS, {
            method: "GET",
            headers: {
                Accept: "application/json",
            },
        })
            .then(async respuesta => {
                if (!respuesta.ok) {
                    throw new Error(
                        `La API de Órdenes respondió HTTP ${respuesta.status}.`,
                    );
                }

                const resultado: unknown = await respuesta.json();

                if (
                    !Array.isArray(resultado) ||
                    !resultado.every(esDemoraApi)
                ) {
                    throw new Error(
                        "La API devolvió una lista de compromisos vencidos con formato no válido.",
                    );
                }

                return resultado;
            })
            .then(resultado => {
                if (!cancelado) {
                    setDemorasApi(resultado);
                }
            })
            .catch(fallo => {
                if (!cancelado) {
                    setDemorasApi([]);
                    setErrorApi(
                        fallo instanceof Error
                            ? fallo.message
                            : "No se pudieron consultar los compromisos vencidos.",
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
    }, [modoPrueba, recarga]);

    const proveedorPorId = new Map(
        ofertas.map(oferta => [
            oferta.proveedor.idProveedor,
            oferta.proveedor.razonSocial,
        ]),
    );

    const demorasBackend: DemoraEntrega[] = demorasApi.map(
        demora => {
            const orden = ordenes.find(
                item => item.idOrden === demora.idOrden,
            );

            const linea = orden?.detalles.find(
                item => item.idDetalle === demora.idDetalle,
            );

            return {
                idOrden: demora.idOrden,
                numeroOrden: demora.numeroOrden,
                idDetalle: demora.idDetalle,
                idCompromiso: demora.idCompromiso,
                proveedor:
                    proveedorPorId.get(demora.proveedorId) ??
                    `Proveedor ${demora.proveedorId}`,
                producto:
                    linea?.producto.descripcion ??
                    `Producto ${demora.productoId}`,
                fechaEntrega: demora.fechaComprometida,
                cantidadPendiente: demora.cantidadPendiente,
            };
        },
    );

    const demorasLocales = modoPrueba
        ? calcularDemoras(
              ordenes,
              ofertas,
              recepcionesValidadas,
              fechaConsulta,
          )
        : [];

    const demoras = modoPrueba
        ? demorasLocales
        : demorasBackend;

    return (
        <section className="ordenes-compra__tarjeta">
            <h2>Compromisos de entrega vencidos</h2>

            {import.meta.env.DEV && (
                <label className="ordenes-compra__campo">
                    Fecha de consulta para pruebas (opcional)
                    <input
                        type="date"
                        value={fechaPrueba}
                        onChange={evento =>
                            setFechaPrueba(evento.target.value)
                        }
                    />
                </label>
            )}

            <p>
                {modoPrueba
                    ? `Fecha de consulta de prueba: ${fechaConsulta}`
                    : `Fecha de consulta: ${fechaConsulta}`}
            </p>

            {modoPrueba && (
                <p>
                    Vista local de prueba. Borra la fecha para consultar
                    los datos del backend.
                </p>
            )}

            {cargando && (
                <p role="status">
                    Consultando compromisos vencidos…
                </p>
            )}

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

            {!cargando &&
                !errorApi &&
                demoras.length === 0 && (
                    <p>
                        No hay compromisos vencidos con cantidades
                        pendientes.
                    </p>
                )}

            {demoras.length > 0 && (
                <div className="ordenes-compra__tabla">
                    <table>
                        <thead>
                            <tr>
                                <th scope="col">Proveedor</th>
                                <th scope="col">Orden</th>
                                <th scope="col">Producto</th>
                                <th scope="col">Fecha comprometida</th>
                                <th scope="col">Cantidad pendiente</th>
                                <th scope="col">Acción</th>
                            </tr>
                        </thead>

                        <tbody>
                            {demoras.map(demora => (
                                <tr
                                    key={`${demora.idOrden}-${demora.idDetalle}-${demora.idCompromiso}`}
                                >
                                    <td>{demora.proveedor}</td>
                                    <td>{demora.numeroOrden}</td>
                                    <td>{demora.producto}</td>
                                    <td>{demora.fechaEntrega}</td>
                                    <td>
                                        <strong>
                                            {demora.cantidadPendiente}
                                        </strong>
                                    </td>
                                    <td>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                onVerCompromiso(demora)
                                            }
                                        >
                                            Ver compromiso
                                        </button>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}