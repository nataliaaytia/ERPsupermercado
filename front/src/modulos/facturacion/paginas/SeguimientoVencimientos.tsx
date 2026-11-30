import { useEffect, useState } from 'react';
import { fechaHoy, formatearFecha } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { consultarSeguimientoVencimientos } from '../servicios/vencimientosApi';
import type {
  FiltroEstadoVencimientoApi,
  ResumenVencimientosApi,
} from '../tipos';
import './SeguimientoVencimientos.css';

const ETIQUETAS_ESTADO: Record<
  FiltroEstadoVencimientoApi,
  { texto: string; clase: string }
> = {
  TODOS: { texto: 'Todos', clase: 'etiqueta etiqueta--info' },
  VENCIDA: { texto: 'Vencida', clase: 'etiqueta etiqueta--error' },
  PROXIMA: { texto: 'Próxima a vencer', clase: 'etiqueta etiqueta--advertencia' },
  EN_PLAZO: { texto: 'En plazo', clase: 'etiqueta etiqueta--exito' },
  SIN_PROGRAMAR: {
    texto: 'Sin programar',
    clase: 'etiqueta etiqueta--info',
  },
};

const ESTADOS_VENCIMIENTO: FiltroEstadoVencimientoApi[] = [
  'TODOS',
  'VENCIDA',
  'PROXIMA',
  'EN_PLAZO',
  'SIN_PROGRAMAR',
];

interface Filtros {
  estadoVencimiento: FiltroEstadoVencimientoApi;
  fechaCorte: string;
  diasProximo: string;
}

interface EstadoConsulta {
  clave: string;
  resumen: ResumenVencimientosApi | null;
  error: string;
}

function fechaCalendarioValida(valor: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo consultar el seguimiento de vencimientos.';
}

function textoDias(dias: number | null): string {
  if (dias === null) return 'Sin fecha de vencimiento';
  if (dias < 0) {
    const vencidos = Math.abs(dias);
    return `${vencidos} ${vencidos === 1 ? 'día de atraso' : 'días de atraso'}`;
  }
  if (dias === 0) return 'Vence en la fecha de corte';
  return `${dias} ${dias === 1 ? 'día restante' : 'días restantes'}`;
}

export default function SeguimientoVencimientos() {
  const [filtros, setFiltros] = useState<Filtros>({
    estadoVencimiento: 'TODOS',
    fechaCorte: fechaHoy(),
    diasProximo: '7',
  });
  const [revision, setRevision] = useState(0);
  const [consulta, setConsulta] = useState<EstadoConsulta>({
    clave: '',
    resumen: null,
    error: '',
  });

  const diasProximo = Number(filtros.diasProximo);
  const filtrosValidos =
    fechaCalendarioValida(filtros.fechaCorte) &&
    Number.isSafeInteger(diasProximo) &&
    diasProximo >= 0;
  const claveConsulta = [
    filtros.estadoVencimiento,
    filtros.fechaCorte,
    filtros.diasProximo,
    revision,
  ].join(':');
  const cargando = filtrosValidos && consulta.clave !== claveConsulta;
  const resumen =
    consulta.clave === claveConsulta ? consulta.resumen : null;
  const error = consulta.clave === claveConsulta ? consulta.error : '';

  useEffect(() => {
    let vigente = true;
    if (!filtrosValidos) return;

    void consultarSeguimientoVencimientos({
      estadoVencimiento: filtros.estadoVencimiento,
      fechaCorte: filtros.fechaCorte,
      diasProximo,
    })
      .then((resultado) => {
        if (!vigente) return;
        setConsulta({ clave: claveConsulta, resumen: resultado, error: '' });
      })
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setConsulta({
          clave: claveConsulta,
          resumen: null,
          error: errorDe(fallo),
        });
      });

    return () => {
      vigente = false;
    };
  }, [
    claveConsulta,
    diasProximo,
    filtros.estadoVencimiento,
    filtros.fechaCorte,
    filtrosValidos,
  ]);

  function cambiarFiltro<K extends keyof Filtros>(
    campo: K,
    valor: Filtros[K],
  ) {
    setFiltros((actual) => ({ ...actual, [campo]: valor }));
  }

  function cambiarEstado(valor: string) {
    const estado = ESTADOS_VENCIMIENTO.find((item) => item === valor);
    if (estado) cambiarFiltro('estadoVencimiento', estado);
  }

  return (
    <div className="seguimiento-vencimientos">
      <section className="tarjeta">
        <h2>Obligaciones vencidas y próximas a vencer</h2>
        <p>
          La clasificación y los saldos provienen de Facturación. Las notas de
          crédito solo afectan el saldo después de que su aplicación haya sido
          confirmada por el backend.
        </p>

        <div className="seguimiento-vencimientos__filtros">
          <label className="campo">
            Estado de vencimiento
            <select
              value={filtros.estadoVencimiento}
              onChange={(evento) => cambiarEstado(evento.target.value)}
            >
              {ESTADOS_VENCIMIENTO.map((estado) => (
                <option key={estado} value={estado}>
                  {ETIQUETAS_ESTADO[estado].texto}
                </option>
              ))}
            </select>
          </label>

          <label className="campo">
            Fecha de corte
            <input
              type="date"
              value={filtros.fechaCorte}
              onChange={(evento) =>
                cambiarFiltro('fechaCorte', evento.target.value)
              }
            />
          </label>

          <label className="campo">
            Días de anticipación
            <input
              type="number"
              min="0"
              step="1"
              value={filtros.diasProximo}
              onChange={(evento) =>
                cambiarFiltro('diasProximo', evento.target.value)
              }
              aria-describedby="seguimiento-vencimientos-ayuda"
            />
            <small id="seguimiento-vencimientos-ayuda">
              Valor inicial del backend: 7 días.
            </small>
          </label>

          <button
            type="button"
            className="btn-secundario"
            onClick={() => setRevision((actual) => actual + 1)}
            disabled={!filtrosValidos || cargando}
          >
            Actualizar listado
          </button>
        </div>

        {!filtrosValidos && (
          <p className="alerta alerta--error" role="alert">
            Ingresa una fecha de corte válida y una anticipación expresada en
            días enteros, igual o mayor que cero.
          </p>
        )}
      </section>

      {cargando && (
        <p className="texto-secundario" role="status">
          Consultando obligaciones del backend…
        </p>
      )}

      {!cargando && error && (
        <p className="alerta alerta--error" role="alert">
          No se pudo consultar el listado: {error}
        </p>
      )}

      {!cargando && !error && resumen && (
        <>
          <section className="tarjeta seguimiento-vencimientos__resumen">
            <div>
              <span>Obligaciones en el resultado</span>
              <strong>{resumen.totalObligaciones}</strong>
            </div>
            <div>
              <span>Saldo pendiente consolidado</span>
              <strong>{moneda(resumen.saldoTotalPendiente)}</strong>
            </div>
            <p>
              Fecha de corte: <strong>{formatearFecha(resumen.fechaCorte)}</strong>
              {' · '}Ventana de próximas: <strong>{resumen.diasProximo} días</strong>
              {' · '}Filtro:{' '}
              <strong>
                {ETIQUETAS_ESTADO[resumen.filtroEstadoVencimiento].texto}
              </strong>
            </p>
          </section>

          {resumen.obligaciones.length === 0 ? (
            <p className="estado-vacio">
              No hay obligaciones con saldo pendiente para los filtros
              seleccionados al corte indicado.
            </p>
          ) : (
            <section className="tarjeta">
              <div className="tabla-contenedor">
                <table className="seguimiento-vencimientos__tabla">
                  <thead>
                    <tr>
                      <th>Obligación / factura</th>
                      <th>Proveedor</th>
                      <th>Emisión</th>
                      <th>Vencimiento</th>
                      <th>Importe original</th>
                      <th>Importe pendiente</th>
                      <th>Estado al corte</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.obligaciones.map((obligacion) => {
                      const estado =
                        ETIQUETAS_ESTADO[obligacion.estadoVencimiento];
                      return (
                        <tr key={obligacion.idFactura}>
                          <td>
                            <strong>{obligacion.numeroFactura}</strong>
                            <small>
                              Factura #{obligacion.idFactura} · Orden #
                              {obligacion.idOrden}
                            </small>
                          </td>
                          <td>
                            {obligacion.razonSocialProveedor}
                            <small>Proveedor #{obligacion.idProveedor}</small>
                          </td>
                          <td>{formatearFecha(obligacion.fechaEmision)}</td>
                          <td>
                            {obligacion.fechaVencimiento
                              ? formatearFecha(obligacion.fechaVencimiento)
                              : 'Sin programar'}
                          </td>
                          <td>
                            {obligacion.montoTotal === null
                              ? 'No disponible'
                              : moneda(obligacion.montoTotal)}
                          </td>
                          <td>{moneda(obligacion.saldoPendiente)}</td>
                          <td>
                            <span className={estado.clase}>{estado.texto}</span>
                            <small>{textoDias(obligacion.diasDiferencia)}</small>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
