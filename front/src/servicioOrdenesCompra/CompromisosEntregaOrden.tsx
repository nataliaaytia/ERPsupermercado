import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type { OrdenCompra } from "./tipos";
import {
  consultarCompromisosApi,
  consultarOrdenesAprobadasApi,
  fechaHoy,
  registrarCompromisoApi,
} from "./compromisosEntrega";
import type { CompromisoEntregaApi } from "./compromisosEntrega";

interface CompromisosEntregaOrdenProps {
  ordenes: OrdenCompra[];
  idOrdenInicial?: number | null;
  idCompromisoInicial?: number | null;
}

export default function CompromisosEntregaOrden({
  ordenes,
  idOrdenInicial = null,
  idCompromisoInicial = null,
}: CompromisosEntregaOrdenProps) {
  const [ordenesApi, setOrdenesApi] = useState<
    OrdenCompra[] | null
  >(null);
  const [cargandoOrdenes, setCargandoOrdenes] = useState(true);
  const [errorCargaOrdenes, setErrorCargaOrdenes] = useState("");
  const [recargaOrdenes, setRecargaOrdenes] = useState(0);

  const [idOrden, setIdOrden] = useState(
    idOrdenInicial ? String(idOrdenInicial) : "",
  );
  const [idDetalle, setIdDetalle] = useState("");
  const [fechaEntrega, setFechaEntrega] = useState(fechaHoy);
  const [cantidad, setCantidad] = useState("");
  const [observacion, setObservacion] = useState("");
  const [compromisos, setCompromisos] = useState<
    CompromisoEntregaApi[]
  >([]);
  const [ordenCompromisosCargada, setOrdenCompromisosCargada] =
    useState<number | null>(null);
  const [cargandoCompromisos, setCargandoCompromisos] =
    useState(false);
  const [recarga, setRecarga] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [errorCarga, setErrorCarga] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [idCompromisoResaltado, setIdCompromisoResaltado] =
    useState<number | null>(idCompromisoInicial);

  useEffect(() => {
    let cancelado = false;

    setCargandoOrdenes(true);
    setErrorCargaOrdenes("");

    consultarOrdenesAprobadasApi()
      .then(resultado => {
        if (!cancelado) {
          setOrdenesApi(resultado);
        }
      })
      .catch(fallo => {
        if (!cancelado) {
          setErrorCargaOrdenes(
            fallo instanceof Error
              ? fallo.message
              : "No se pudieron consultar las órdenes aprobadas.",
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

  useEffect(() => {
    if (!mensaje) return;

    const temporizador = window.setTimeout(
      () => setMensaje(""),
      3500,
    );

    return () => window.clearTimeout(temporizador);
  }, [mensaje]);

  useEffect(() => {
    let cancelado = false;

    if (!idOrden) {
      setCompromisos([]);
      setOrdenCompromisosCargada(null);
      setErrorCarga("");
      setCargandoCompromisos(false);

      return () => {
        cancelado = true;
      };
    }

    const idOrdenSeleccionada = Number(idOrden);

    setCompromisos([]);
    setOrdenCompromisosCargada(null);
    setErrorCarga("");
    setCargandoCompromisos(true);

    consultarCompromisosApi(idOrdenSeleccionada)
      .then(resultado => {
        if (cancelado) return;

        setCompromisos(resultado);
        setOrdenCompromisosCargada(idOrdenSeleccionada);
      })
      .catch(fallo => {
        if (cancelado) return;

        setErrorCarga(
          fallo instanceof Error
            ? fallo.message
            : "No se pudieron consultar los compromisos de la orden.",
        );
      })
      .finally(() => {
        if (!cancelado) {
          setCargandoCompromisos(false);
        }
      });

    return () => {
      cancelado = true;
    };
  }, [idOrden, recarga]);

  useEffect(() => {
    if (
      idCompromisoResaltado === null ||
      !idOrden ||
      ordenCompromisosCargada !== Number(idOrden)
    ) {
      return;
    }

    const compromisoExiste = compromisos.some(
      compromiso =>
        compromiso.idCompromiso === idCompromisoResaltado,
    );

    if (!compromisoExiste) {
      setError(
        "No se encontró el compromiso solicitado en esta orden.",
      );
      return;
    }

    window.requestAnimationFrame(() => {
      document
        .getElementById(
          `compromiso-${idCompromisoResaltado}`,
        )
        ?.scrollIntoView({
          behavior: "smooth",
          block: "center",
        });
    });

    setMensaje("Se abrió el compromiso vencido seleccionado.");
  }, [
    compromisos,
    idCompromisoResaltado,
    idOrden,
    ordenCompromisosCargada,
  ]);

  const ordenesDisponibles = ordenesApi ?? ordenes;

  const confirmadas = ordenesDisponibles.filter(
    orden =>
      orden.estado === "Confirmada" ||
      orden.estado === "APROBADA",
  );

  const orden = confirmadas.find(
    item => item.idOrden === Number(idOrden),
  );

  const detalle = orden?.detalles.find(
    item => item.idDetalle === Number(idDetalle),
  );

  const compromisosDeOrden =
    orden && ordenCompromisosCargada === orden.idOrden
      ? compromisos.filter(
          compromiso => compromiso.idOrden === orden.idOrden,
        )
      : [];

  const comprometida = detalle
    ? compromisosDeOrden
        .filter(
          compromiso =>
            compromiso.idDetalle === detalle.idDetalle,
        )
        .reduce(
          (total, compromiso) =>
            total + compromiso.cantidad,
          0,
        )
    : 0;

  const pendiente = detalle
    ? detalle.cantidad - comprometida
    : 0;

  const listaOrdenada = [...compromisosDeOrden].sort(
    (a, b) =>
      a.fechaEntrega.localeCompare(b.fechaEntrega) ||
      a.idCompromiso - b.idCompromiso,
  );

  const puedeRegistrar =
    Boolean(detalle) &&
    pendiente > 0 &&
    !cargandoCompromisos &&
    !guardando &&
    !errorCarga &&
    ordenCompromisosCargada === orden?.idOrden;

  function limpiarAvisos() {
    setError("");
    setMensaje("");
  }

  async function guardar(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();
    limpiarAvisos();

    if (!orden || !detalle) {
      setError(
        "Selecciona una orden confirmada y una de sus líneas.",
      );
      return;
    }

    if (
      errorCarga ||
      ordenCompromisosCargada !== orden.idOrden
    ) {
      setError(
        "Espera a que se carguen los compromisos de la orden antes de registrar uno nuevo.",
      );
      return;
    }

    if (!fechaEntrega) {
      setError("La fecha de entrega es obligatoria.");
      return;
    }

    const fechaMinima =
      orden.fecha > fechaHoy() ? orden.fecha : fechaHoy();

    if (fechaEntrega < fechaMinima) {
      setError(
        "La fecha de entrega no puede ser anterior a hoy ni a la fecha de la orden.",
      );
      return;
    }

    if (!/^\d+$/.test(cantidad.trim())) {
      setError(
        "La cantidad debe ser un número entero mayor que cero.",
      );
      return;
    }

    const cantidadNumerica = Number(cantidad);

    if (
      !Number.isSafeInteger(cantidadNumerica) ||
      cantidadNumerica <= 0
    ) {
      setError(
        "La cantidad debe ser un número entero mayor que cero.",
      );
      return;
    }

    if (cantidadNumerica > pendiente) {
      setError(
        `La cantidad supera el saldo de la línea: ${Math.max(
          0,
          pendiente,
        )}.`,
      );
      return;
    }

    setGuardando(true);

    try {
      const compromiso = await registrarCompromisoApi({
        idOrden: orden.idOrden,
        idDetalle: detalle.idDetalle,
        fechaEntrega,
        cantidad,
        observacion,
      });

      setCompromisos(actuales =>
        [...actuales, compromiso].sort(
          (a, b) =>
            a.fechaEntrega.localeCompare(b.fechaEntrega) ||
            a.idCompromiso - b.idCompromiso,
        ),
      );

      setCantidad("");
      setObservacion("");
      setMensaje(
        "Compromiso de entrega registrado correctamente.",
      );
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : "No se pudo guardar el compromiso.",
      );
    } finally {
      setGuardando(false);
    }
  }

  if (cargandoOrdenes && ordenesApi === null) {
    return (
      <div className="ordenes-compra__tarjeta">
        <p role="status">Consultando órdenes aprobadas…</p>
      </div>
    );
  }

  if (confirmadas.length === 0) {
    return (
      <div className="ordenes-compra__tarjeta">
        {errorCargaOrdenes && (
          <div className="ordenes-compra__error" role="alert">
            <p>{errorCargaOrdenes}</p>
            <button
              type="button"
              onClick={() =>
                setRecargaOrdenes(actual => actual + 1)
              }
            >
              Reintentar consulta
            </button>
          </div>
        )}

        {!errorCargaOrdenes && (
          <p>
            No hay órdenes confirmadas disponibles para
            programar entregas.
          </p>
        )}
      </div>
    );
  }

  return (
    <>
      {errorCargaOrdenes && (
        <div className="ordenes-compra__error" role="alert">
          <p>
            No se pudieron cargar las órdenes del backend:
            {" "}{errorCargaOrdenes}
          </p>
          <button
            type="button"
            onClick={() =>
              setRecargaOrdenes(actual => actual + 1)
            }
          >
            Reintentar consulta
          </button>
        </div>
      )}

      <label className="ordenes-compra__campo">
        Orden confirmada
        <select
          value={idOrden}
          onChange={evento => {
            setIdOrden(evento.target.value);
            setIdDetalle("");
            setIdCompromisoResaltado(null);
            setFechaEntrega(fechaHoy());
            setCantidad("");
            setObservacion("");
            limpiarAvisos();
          }}
        >
          <option value="">Selecciona una orden</option>

          {confirmadas.map(item => (
            <option key={item.idOrden} value={item.idOrden}>
              {item.numero}
            </option>
          ))}
        </select>
      </label>

      {orden && (
        <>
          <div className="ordenes-compra__resumen">
            <strong>{orden.numero}</strong>

            <span>Fecha de orden: {orden.fecha}</span>

            <span className="ordenes-compra__estado">
              {orden.estado}
            </span>
          </div>

          {cargandoCompromisos && (
            <p role="status">
              Consultando compromisos de entrega…
            </p>
          )}

          {errorCarga && (
            <div className="ordenes-compra__error" role="alert">
              <p>{errorCarga}</p>
              <button
                type="button"
                onClick={() => setRecarga(actual => actual + 1)}
              >
                Reintentar consulta
              </button>
            </div>
          )}

          <form
            className="ordenes-compra__tarjeta"
            onSubmit={guardar}
            noValidate
          >
            <h2>Registrar compromiso de entrega</h2>

            <label className="ordenes-compra__campo">
              Línea de la orden
              <select
                value={idDetalle}
                onChange={evento => {
                  setIdDetalle(evento.target.value);
                  setCantidad("");
                  limpiarAvisos();
                }}
              >
                <option value="">Selecciona una línea</option>

                {orden.detalles.map((linea, indice) => (
                  <option
                    key={linea.idDetalle}
                    value={linea.idDetalle}
                  >
                    {indice + 1}. {linea.producto.descripcion}
                  </option>
                ))}
              </select>
            </label>

            {detalle && (
              <dl className="ordenes-compra__cantidades">
                <div>
                  <dt>Ordenado</dt>
                  <dd>{detalle.cantidad}</dd>
                </div>

                <div>
                  <dt>Comprometido</dt>
                  <dd>{comprometida}</dd>
                </div>

                <div>
                  <dt>Por programar</dt>
                  <dd>{pendiente}</dd>
                </div>
              </dl>
            )}

            <fieldset disabled={!puedeRegistrar}>
              <div className="ordenes-compra__fila">
                <label className="ordenes-compra__campo">
                  Fecha de entrega
                  <input
                    type="date"
                    value={fechaEntrega}
                    min={
                      orden.fecha > fechaHoy()
                        ? orden.fecha
                        : fechaHoy()
                    }
                    onChange={evento => {
                      setFechaEntrega(evento.target.value);
                      limpiarAvisos();
                    }}
                    required
                  />
                </label>

                <label className="ordenes-compra__campo">
                  Cantidad
                  <input
                    type="number"
                    min="1"
                    max={Math.max(0, pendiente)}
                    step="1"
                    value={cantidad}
                    onChange={evento => {
                      setCantidad(evento.target.value);
                      limpiarAvisos();
                    }}
                    required
                  />
                </label>
              </div>

              <label className="ordenes-compra__campo">
                Observación
                <textarea
                  rows={3}
                  value={observacion}
                  onChange={evento => {
                    setObservacion(evento.target.value);
                    limpiarAvisos();
                  }}
                />
              </label>

              <button type="submit" disabled={guardando}>
                {guardando
                  ? "Guardando…"
                  : "Guardar compromiso"}
              </button>
            </fieldset>

            {detalle && pendiente <= 0 && (
              <p>
                Esta línea ya tiene toda su cantidad
                programada.
              </p>
            )}

            {error && (
              <p
                className="ordenes-compra__error"
                role="alert"
              >
                {error}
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
          </form>

          <section className="ordenes-compra__tarjeta">
            <h2>Compromisos registrados</h2>

            {listaOrdenada.length === 0 ? (
              <p>
                Esta orden todavía no tiene compromisos de
                entrega.
              </p>
            ) : (
              <div className="ordenes-compra__tabla">
                <table>
                  <thead>
                    <tr>
                      <th>Línea</th>
                      <th>Producto</th>
                      <th>Fecha de entrega</th>
                      <th>Cantidad</th>
                      <th>Estado</th>
                      <th>Observación</th>
                    </tr>
                  </thead>

                  <tbody>
                    {listaOrdenada.map(compromiso => {
                      const linea = orden.detalles.find(
                        item =>
                          item.idDetalle ===
                          compromiso.idDetalle,
                      );

                      const numeroLinea = linea
                        ? orden.detalles.indexOf(linea) + 1
                        : "—";

                      const esCompromisoResaltado =
                        compromiso.idCompromiso ===
                        idCompromisoResaltado;

                      return (
                        <tr
                          id={`compromiso-${compromiso.idCompromiso}`}
                          key={compromiso.idCompromiso}
                          style={
                            esCompromisoResaltado
                              ? {
                                  outline:
                                    "2px solid #f0ad4e",
                                  backgroundColor:
                                    "rgba(240, 173, 78, 0.12)",
                                }
                              : undefined
                          }
                        >
                          <td>{numeroLinea}</td>

                          <td>
                            {linea?.producto.descripcion ??
                              `Producto ${compromiso.productoId}`}
                          </td>

                          <td>{compromiso.fechaEntrega}</td>

                          <td>{compromiso.cantidad}</td>

                          <td>{compromiso.estado}</td>

                          <td>
                            {compromiso.observacion || "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </>
  );
}