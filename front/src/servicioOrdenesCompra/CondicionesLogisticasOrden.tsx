// NATALIA - SCRUM 524

import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import type {
  CondicionesLogisticas,
  OrdenCompra,
} from "./tipos";
import {
  consultarCondicionesLogisticasApi,
  guardarCondicionesLogisticasApi,
  puedeEditarLogistica,
} from "./condicionesLogisticas";

interface Props {
  ordenes: OrdenCompra[];
  onGuardar: (ordenes: OrdenCompra[]) => void;
}

interface FormularioProps {
  orden: OrdenCompra;
  onGuardar: (
    idOrden: number,
    condiciones: CondicionesLogisticas,
  ) => void;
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

async function consultarOrdenesLogisticasApi(): Promise<OrdenCompra[]> {
  let respuesta: Response;

  try {
    respuesta = await fetch(
      `${API_ORDENES}/buscar?page=0&size=100`,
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
    throw new Error(
      `La API de Órdenes respondió HTTP ${respuesta.status} al consultar las órdenes.`,
    );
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
        typeof resumen.estado !== "string" ||
        typeof resumen.total !== "number" ||
        !Number.isFinite(resumen.total)
      ) {
        throw new Error(
          "La API devolvió una orden con formato no válido.",
        );
      }

      const condiciones =
        await consultarCondicionesLogisticasApi(
          resumen.idOrden,
        );

      return {
        idOrden: resumen.idOrden,
        idOfertaOrigen:
          typeof resumen.idOferta === "number"
            ? resumen.idOferta
            : undefined,
        numero: resumen.numero,
        fecha: resumen.fecha,
        estado: resumen.estado,
        total: resumen.total,
        observacion: "",
        detalles: [],
        condicionesLogisticas: condiciones ?? undefined,
      };
    }),
  );
}

function FormularioLogistica({
  orden,
  onGuardar,
}: FormularioProps) {
  const [datos, setDatos] = useState<CondicionesLogisticas>(
    () => ({
      destino: orden.condicionesLogisticas?.destino ?? "",
      horario: orden.condicionesLogisticas?.horario ?? "",
      responsableEntrega:
        orden.condicionesLogisticas?.responsableEntrega ?? "",
    }),
  );

  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState("");

  useEffect(() => {
    setDatos({
      destino: orden.condicionesLogisticas?.destino ?? "",
      horario: orden.condicionesLogisticas?.horario ?? "",
      responsableEntrega:
        orden.condicionesLogisticas?.responsableEntrega ?? "",
    });
    setError("");
    setMensaje("");
  }, [orden]);

  const editable = puedeEditarLogistica(orden);
  const registradas = orden.condicionesLogisticas;

  function cambiar(
    campo: keyof CondicionesLogisticas,
    valor: string,
  ) {
    setDatos(actuales => ({
      ...actuales,
      [campo]: valor,
    }));
    setError("");
    setMensaje("");
  }

  async function guardar(
    evento: FormEvent<HTMLFormElement>,
  ) {
    evento.preventDefault();
    setError("");
    setMensaje("");

    if (
      !datos.destino.trim() ||
      !datos.horario.trim() ||
      !datos.responsableEntrega.trim()
    ) {
      setError(
        "Completa el destino, el horario y el responsable de entrega.",
      );
      return;
    }

    setGuardando(true);

    try {
      const condicionesGuardadas =
        await guardarCondicionesLogisticasApi(
          orden.idOrden,
          datos,
        );

      setDatos(condicionesGuardadas);
      onGuardar(orden.idOrden, condicionesGuardadas);
      setMensaje("Condiciones logísticas guardadas correctamente.");
    } catch (fallo) {
      setError(
        fallo instanceof Error
          ? fallo.message
          : "No se pudieron guardar las condiciones logísticas.",
      );
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <p>
        <strong>{orden.numero}</strong>
        {" · "}
        {orden.estado}
      </p>

      {registradas ? (
        <div>
          <h3>Condiciones registradas</h3>

          <dl>
            <dt>Destino</dt>
            <dd>{registradas.destino}</dd>

            <dt>Horario</dt>
            <dd>{registradas.horario}</dd>

            <dt>Responsable de entrega</dt>
            <dd>{registradas.responsableEntrega}</dd>
          </dl>
        </div>
      ) : (
        <p>
          Esta orden todavía no tiene condiciones logísticas.
        </p>
      )}

      {editable ? (
        <form onSubmit={guardar} noValidate>
          <fieldset disabled={guardando}>
            <label className="ordenes-compra__campo">
              Destino
              <input
                type="text"
                maxLength={255}
                value={datos.destino}
                onChange={evento =>
                  cambiar("destino", evento.target.value)
                }
                placeholder="Ej. Almacén central, entrada de carga"
                required
              />
            </label>

            <label className="ordenes-compra__campo">
              Horario de entrega
              <input
                type="text"
                maxLength={100}
                value={datos.horario}
                onChange={evento =>
                  cambiar("horario", evento.target.value)
                }
                placeholder="Ej. Lunes a viernes, de 08:00 a 12:00"
                required
              />
            </label>

            <label className="ordenes-compra__campo">
              Responsable de entrega
              <input
                type="text"
                maxLength={100}
                value={datos.responsableEntrega}
                onChange={evento =>
                  cambiar(
                    "responsableEntrega",
                    evento.target.value,
                  )
                }
                required
              />
            </label>

            <button type="submit">
              {guardando
                ? "Guardando…"
                : "Guardar condiciones"}
            </button>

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
          </fieldset>
        </form>
      ) : (
        <p>
          Esta orden está disponible solo para consulta.
        </p>
      )}
    </>
  );
}

export default function CondicionesLogisticasOrden({
  ordenes,
  onGuardar,
}: Props) {
  const [ordenesApi, setOrdenesApi] = useState<
    OrdenCompra[] | null
  >(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState("");
  const [recarga, setRecarga] = useState(0);
  const [idOrden, setIdOrden] = useState("");

  useEffect(() => {
    let cancelado = false;

    setCargando(true);
    setErrorCarga("");

    consultarOrdenesLogisticasApi()
      .then(resultado => {
        if (!cancelado) {
          setOrdenesApi(resultado);
        }
      })
      .catch(fallo => {
        if (!cancelado) {
          setErrorCarga(
            fallo instanceof Error
              ? fallo.message
              : "No se pudieron consultar las órdenes.",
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

  const ordenesDisponibles = ordenesApi ?? ordenes;

  const orden = ordenesDisponibles.find(
    item => String(item.idOrden) === idOrden,
  );

  function reflejarGuardado(
    idOrdenGuardada: number,
    condiciones: CondicionesLogisticas,
  ) {
    setOrdenesApi(actuales =>
      actuales?.map(item =>
        item.idOrden === idOrdenGuardada
          ? { ...item, condicionesLogisticas: condiciones }
          : item,
      ) ?? null,
    );

    if (
      ordenes.some(item => item.idOrden === idOrdenGuardada)
    ) {
      onGuardar(
        ordenes.map(item =>
          item.idOrden === idOrdenGuardada
            ? { ...item, condicionesLogisticas: condiciones }
            : item,
        ),
      );
    }
  }

  return (
    <section className="ordenes-compra__tarjeta">
      <h2>Condiciones logísticas</h2>

      {cargando && (
        <p role="status">Consultando órdenes…</p>
      )}

      {errorCarga && (
        <div className="ordenes-compra__error" role="alert">
          <p>
            No se pudieron cargar las órdenes del backend:
            {" "}{errorCarga}
          </p>
          <button
            type="button"
            onClick={() => setRecarga(actual => actual + 1)}
          >
            Reintentar consulta
          </button>
        </div>
      )}

      {!cargando && ordenesDisponibles.length === 0 ? (
        <p>Todavía no hay órdenes de compra disponibles.</p>
      ) : (
        <label className="ordenes-compra__campo">
          Orden de compra
          <select
            value={idOrden}
            onChange={evento =>
              setIdOrden(evento.target.value)
            }
          >
            <option value="">Selecciona una orden</option>

            {ordenesDisponibles.map(item => (
              <option
                key={item.idOrden}
                value={item.idOrden}
              >
                {item.numero}
                {" · "}
                {item.estado}
              </option>
            ))}
          </select>
        </label>
      )}

      {orden && (
        <FormularioLogistica
          key={orden.idOrden}
          orden={orden}
          onGuardar={reflejarGuardado}
        />
      )}
    </section>
  );
}