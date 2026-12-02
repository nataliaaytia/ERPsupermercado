import { useEffect, useState, type FormEvent } from 'react';
import { catalogos } from '../../../config/catalogos';
import { useSesion } from '../../../contexto/SesionContext';
import { formatearFecha, formatearFechaHora, sumarDias } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import {
  consultarHistorialVencimiento,
  consultarObligacionesConSaldo,
  programarVencimientoFactura,
} from '../servicios/vencimientosApi';
import type {
  ObligacionVencimientoApi,
  TipoProgramacionVencimiento,
  VencimientoFacturaApi,
} from '../tipos';
import { useCompras } from '../../../estado/useCompras';
import { limpiarMensaje, numeroOrden, textoCondicionPago, textoEstado } from '../servicios/textosFacturacion';
import './ProgramarVencimientos.css';

const CONDICION_PERSONALIZADA = {
  codigo: 'PERSONALIZADA',
  nombre: 'Personalizada (requiere fecha manual)',
};

const CONDICIONES_PAGO = [
  ...catalogos.condicionesPagoFactura,
  CONDICION_PERSONALIZADA,
];

interface EstadoListado {
  revision: number;
  obligaciones: ObligacionVencimientoApi[];
  error: string;
}

interface EstadoHistorial {
  clave: string;
  registros: VencimientoFacturaApi[];
  error: string;
}

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo completar la operación de vencimiento.';
}

function esFechaCalendario(valor: string): boolean {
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

function tipoInicial(
  obligacion: ObligacionVencimientoApi,
  condicion: string,
  historial: readonly VencimientoFacturaApi[],
): TipoProgramacionVencimiento {
  if (condicion === 'PERSONALIZADA') return 'AUTORIZADA_MANUAL';

  const ultimo = historial[0];
  if (ultimo?.condicionPago === condicion) return ultimo.tipoProgramacion;

  const plazo = catalogos.condicionesPagoFactura.find(
    (item) => item.codigo === condicion,
  );
  const calculada =
    plazo && esFechaCalendario(obligacion.fechaEmision)
      ? sumarDias(obligacion.fechaEmision, plazo.dias)
      : null;
  if (
    obligacion.fechaVencimiento &&
    calculada &&
    obligacion.fechaVencimiento !== calculada
  ) {
    return 'AUTORIZADA_MANUAL';
  }
  return 'CALCULADA';
}

function actualizarObligacion(
  obligacion: ObligacionVencimientoApi,
  respuesta: VencimientoFacturaApi,
): ObligacionVencimientoApi {
  return {
    ...obligacion,
    condicionPago: respuesta.condicionPago,
    fechaVencimiento: respuesta.fechaVencimiento,
    montoTotal: respuesta.montoTotal,
    saldoPendiente: respuesta.saldoPendiente,
    estadoFactura: respuesta.estadoFactura,
  };
}

export default function ProgramarVencimientos() {
  const compras = useCompras();
  const { usuario } = useSesion();
  const [revisionListado, setRevisionListado] = useState(0);
  const [listado, setListado] = useState<EstadoListado>({
    revision: -1,
    obligaciones: [],
    error: '',
  });
  const [idFacturaSeleccionada, setIdFacturaSeleccionada] = useState('');
  const [condicionPago, setCondicionPago] = useState('');
  const [tipoElegido, setTipoElegido] =
    useState<TipoProgramacionVencimiento | null>(null);
  const [fechaManual, setFechaManual] = useState('');
  const [motivo, setMotivo] = useState('');
  const [claveHistorialRevision, setClaveHistorialRevision] = useState(0);
  const [historial, setHistorial] = useState<EstadoHistorial>({
    clave: '',
    registros: [],
    error: '',
  });
  const [guardando, setGuardando] = useState(false);
  const [errorFormulario, setErrorFormulario] = useState('');
  const [confirmacion, setConfirmacion] = useState('');
  const [avisoActualizacion, setAvisoActualizacion] = useState('');

  const cargandoListado = listado.revision !== revisionListado;
  const obligaciones = listado.obligaciones;
  const obligacion = obligaciones.find(
    (item) => String(item.idFactura) === idFacturaSeleccionada,
  );
  const idFactura = obligacion?.idFactura ?? null;
  const claveHistorial =
    idFactura === null
      ? ''
      : `${idFactura}:${claveHistorialRevision}`;
  const cargandoHistorial =
    idFactura !== null && historial.clave !== claveHistorial;
  const registrosHistorial =
    historial.clave === claveHistorial ? historial.registros : [];
  const errorHistorial =
    historial.clave === claveHistorial ? historial.error : '';

  const condicionActual = obligacion?.condicionPago
    ? CONDICIONES_PAGO.find(
        (item) => item.codigo === obligacion.condicionPago,
      )
    : undefined;

  const modoProgramacion =
    tipoElegido ??
    (obligacion
      ? tipoInicial(obligacion, condicionPago, registrosHistorial)
      : 'CALCULADA');
  const esPersonalizada = condicionPago === 'PERSONALIZADA';
  const usarFechaManual =
    esPersonalizada || modoProgramacion === 'AUTORIZADA_MANUAL';
  const plazoSeleccionado = catalogos.condicionesPagoFactura.find(
    (item) => item.codigo === condicionPago,
  );
  const fechaCalculada =
    obligacion &&
    plazoSeleccionado &&
    esFechaCalendario(obligacion.fechaEmision)
      ? sumarDias(obligacion.fechaEmision, plazoSeleccionado.dias)
      : '';
  const fechaPropuesta = usarFechaManual ? fechaManual : fechaCalculada;
  const motivoRequerido = Boolean(
    usarFechaManual || obligacion?.fechaVencimiento,
  );
  const condicionValida = CONDICIONES_PAGO.some(
    (item) => item.codigo === condicionPago,
  );
  const fechaPropuestaValida =
    esFechaCalendario(fechaPropuesta) &&
    Boolean(obligacion) &&
    fechaPropuesta >= (obligacion?.fechaEmision ?? '');
  const formularioValido =
    Boolean(obligacion) &&
    condicionValida &&
    esFechaCalendario(obligacion?.fechaEmision ?? '') &&
    fechaPropuestaValida &&
    (!motivoRequerido || Boolean(motivo.trim())) &&
    Boolean(usuario?.nombre.trim());

  useEffect(() => {
    let vigente = true;
    void consultarObligacionesConSaldo()
      .then((resultado) => {
        if (!vigente) return;
        setListado({
          revision: revisionListado,
          obligaciones: resultado,
          error: '',
        });
      })
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setListado((actual) => ({
          revision: revisionListado,
          obligaciones: actual.obligaciones,
          error: errorDe(fallo),
        }));
      });

    return () => {
      vigente = false;
    };
  }, [revisionListado]);

  useEffect(() => {
    let vigente = true;
    if (idFactura === null) return;
    void consultarHistorialVencimiento(idFactura)
      .then((resultado) => {
        if (!vigente) return;
        setHistorial({
          clave: claveHistorial,
          registros: resultado,
          error: '',
        });
      })
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setHistorial({
          clave: claveHistorial,
          registros: [],
          error: errorDe(fallo),
        });
      });

    return () => {
      vigente = false;
    };
  }, [claveHistorial, idFactura]);

  function seleccionarObligacion(valor: string) {
    const seleccionada = obligaciones.find(
      (item) => String(item.idFactura) === valor,
    );
    setIdFacturaSeleccionada(valor);
    setCondicionPago(seleccionada?.condicionPago ?? '');
    setTipoElegido(null);
    setFechaManual(seleccionada?.fechaVencimiento ?? '');
    setMotivo('');
    setErrorFormulario('');
    setConfirmacion('');
    setAvisoActualizacion('');
  }

  function cambiarCondicion(valor: string) {
    setCondicionPago(valor);
    setTipoElegido(
      valor === 'PERSONALIZADA' ? 'AUTORIZADA_MANUAL' : 'CALCULADA',
    );
    if (obligacion?.fechaVencimiento) {
      setFechaManual(obligacion.fechaVencimiento);
    } else {
      setFechaManual('');
    }
  }

  function cambiarTipoProgramacion(valor: string) {
    const tipo = valor as TipoProgramacionVencimiento;
    setTipoElegido(tipo);
    if (tipo === 'AUTORIZADA_MANUAL') {
      setFechaManual(obligacion?.fechaVencimiento ?? '');
    }
  }

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    setErrorFormulario('');
    setConfirmacion('');
    setAvisoActualizacion('');

    if (!obligacion) {
      setErrorFormulario('Selecciona una obligación de compra válida.');
      return;
    }
    if (!esFechaCalendario(obligacion.fechaEmision)) {
      setErrorFormulario('La factura no tiene una fecha de emisión válida.');
      return;
    }
    if (!condicionValida) {
      setErrorFormulario('Selecciona una condición de pago reconocida.');
      return;
    }
    if (!fechaPropuestaValida) {
      setErrorFormulario(
        'La fecha de vencimiento debe ser una fecha válida y no anterior a la fecha de emisión.',
      );
      return;
    }
    if (motivoRequerido && !motivo.trim()) {
      setErrorFormulario(
        'Indica el motivo de autorización manual o reprogramación.',
      );
      return;
    }
    if (!usuario?.nombre.trim()) {
      setErrorFormulario(
        'No se pudo identificar al usuario responsable de la programación.',
      );
      return;
    }

    const solicitud = {
      condicionPago,
      usuarioResponsable: usuario.nombre,
      ...(usarFechaManual ? { fechaVencimientoManual: fechaManual } : {}),
      ...(motivo.trim() ? { motivo: motivo.trim() } : {}),
    };

    setGuardando(true);
    try {
      const respuesta = await programarVencimientoFactura(
        obligacion.idFactura,
        solicitud,
      );
      const discrepanciaRespuesta =
        respuesta.condicionPago !== condicionPago ||
        respuesta.fechaVencimiento !== fechaPropuesta ||
        respuesta.tipoProgramacion !== modoProgramacion;

      setListado((actual) => ({
        ...actual,
        obligaciones: actual.obligaciones.map((item) =>
          item.idFactura === obligacion.idFactura
            ? actualizarObligacion(item, respuesta)
            : item,
        ),
      }));
      setHistorial((actual) => ({
        clave: claveHistorial,
        registros: [
          respuesta,
          ...actual.registros.filter(
            (registro) => registro.idHistorial !== respuesta.idHistorial,
          ),
        ],
        error: '',
      }));
      setCondicionPago(respuesta.condicionPago);
      setTipoElegido(respuesta.tipoProgramacion);
      setFechaManual(respuesta.fechaVencimiento);
      setMotivo('');
      setConfirmacion(limpiarMensaje(respuesta.mensaje));

      if (discrepanciaRespuesta) {
        setAvisoActualizacion(
          'El vencimiento se guardó con una condición, fecha o tipo distinto al solicitado. Se muestra el valor guardado.',
        );
      }

      try {
        const [obligacionesActualizadas, historialActualizado] =
          await Promise.all([
            consultarObligacionesConSaldo(),
            consultarHistorialVencimiento(obligacion.idFactura),
          ]);
        if (
          !obligacionesActualizadas.some(
            (item) => item.idFactura === obligacion.idFactura,
          )
        ) {
          throw new Error(
            'El listado actualizado no incluyó la obligación programada.',
          );
        }
        setListado({
          revision: revisionListado,
          obligaciones: obligacionesActualizadas,
          error: '',
        });
        setHistorial({
          clave: claveHistorial,
          registros: historialActualizado,
          error: '',
        });
      } catch (fallo) {
        setAvisoActualizacion(
          `El vencimiento se guardó, pero no se pudo actualizar el listado o el historial: ${errorDe(fallo)} Vuelve a actualizar para ver el estado más reciente.`,
        );
      }

    } catch (fallo) {
      setErrorFormulario(errorDe(fallo));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <div className="programar-vencimientos">
      <section className="tarjeta">
        <h2>Programar vencimiento de obligaciones</h2>
        <p>
          Las obligaciones y fechas actuales se consultan desde Facturación.
          El saldo y el importe original son de solo lectura y no se alteran al
          programar un vencimiento.
        </p>
        <button
          type="button"
          className="btn-secundario"
          onClick={() => setRevisionListado((actual) => actual + 1)}
          disabled={cargandoListado || guardando}
        >
          Actualizar obligaciones
        </button>
      </section>

      {cargandoListado && (
        <p className="texto-secundario" role="status">
          Consultando obligaciones…
        </p>
      )}

      {!cargandoListado && listado.error && (
        <p className="alerta alerta--error" role="alert">
          No se pudo consultar la lista de obligaciones: {listado.error}
        </p>
      )}

      {!cargandoListado && !listado.error && obligaciones.length === 0 && (
        <p className="estado-vacio">
          No hay obligaciones con saldo pendientes de seguimiento.
        </p>
      )}

      {obligaciones.length > 0 && (
        <section className="tarjeta programar-vencimientos__formulario">
          <h3>Seleccionar obligación</h3>
          <label className="campo">
            Obligación de compra
            <select
              value={idFacturaSeleccionada}
              onChange={(evento) =>
                seleccionarObligacion(evento.target.value)
              }
              disabled={cargandoListado || guardando}
            >
              <option value="">Selecciona una factura pendiente</option>
              {obligaciones.map((item) => (
                <option key={item.idFactura} value={item.idFactura}>
                  {item.numeroFactura} · {item.razonSocialProveedor} · Saldo{' '}
                  {moneda(item.saldoPendiente)}
                </option>
              ))}
            </select>
          </label>

          {obligacion && (
            <>
              <dl className="programar-vencimientos__datos">
                <div>
                  <dt>Proveedor</dt>
                  <dd>
                    {obligacion.razonSocialProveedor}
                  </dd>
                </div>
                <div>
                  <dt>Factura asociada</dt>
                  <dd>
                    {obligacion.numeroFactura}
                  </dd>
                </div>
                <div>
                  <dt>Orden de compra</dt>
                  <dd>{numeroOrden(compras, obligacion.idOrden)}</dd>
                </div>
                <div>
                  <dt>Fecha de emisión</dt>
                  <dd>{formatearFecha(obligacion.fechaEmision)}</dd>
                </div>
                <div>
                  <dt>Importe original</dt>
                  <dd>
                    {obligacion.montoTotal === null
                      ? 'No informado'
                      : moneda(obligacion.montoTotal)}
                  </dd>
                </div>
                <div>
                  <dt>Saldo pendiente</dt>
                  <dd>{moneda(obligacion.saldoPendiente)}</dd>
                </div>
                <div>
                  <dt>Condición registrada</dt>
                  <dd>
                    {condicionActual?.nombre ??
                      obligacion.condicionPago ??
                      'Sin condición registrada'}
                  </dd>
                </div>
                <div>
                  <dt>Vencimiento actualmente registrado</dt>
                  <dd>
                    {obligacion.fechaVencimiento
                      ? formatearFecha(obligacion.fechaVencimiento)
                      : 'Sin programar'}
                  </dd>
                </div>
              </dl>

              <form
                className="programar-vencimientos__form"
                onSubmit={(evento) => void guardar(evento)}
              >
                <div className="programar-vencimientos__campos">
                  <label className="campo">
                    Condición de pago <span aria-hidden="true">*</span>
                    <select
                      required
                      value={condicionPago}
                      onChange={(evento) =>
                        cambiarCondicion(evento.target.value)
                      }
                      disabled={guardando}
                    >
                      <option value="">Selecciona una condición</option>
                      {obligacion.condicionPago &&
                        !condicionActual &&
                        obligacion.condicionPago !== 'PERSONALIZADA' && (
                          <option value={obligacion.condicionPago}>
                            {textoCondicionPago(obligacion.condicionPago)} (no reconocida)
                          </option>
                        )}
                      {CONDICIONES_PAGO.map((item) => (
                        <option key={item.codigo} value={item.codigo}>
                          {item.nombre}
                        </option>
                      ))}
                    </select>
                    {plazoSeleccionado && (
                      <small className="texto-secundario">
                        Plazo configurado: {plazoSeleccionado.dias} día(s).
                      </small>
                    )}
                    {esPersonalizada && (
                      <small className="texto-secundario">
                        Esta condición necesita una fecha manual autorizada y un
                        motivo.
                      </small>
                    )}
                  </label>

                  <label className="campo">
                    Tipo de programación
                    <select
                      value={modoProgramacion}
                      onChange={(evento) =>
                        cambiarTipoProgramacion(evento.target.value)
                      }
                      disabled={guardando || esPersonalizada}
                    >
                      <option value="CALCULADA">
                        Calcular según condición de pago
                      </option>
                      <option value="AUTORIZADA_MANUAL">
                        Autorizar una fecha manual
                      </option>
                    </select>
                  </label>

                  {usarFechaManual ? (
                    <label className="campo">
                      Fecha de vencimiento autorizada{' '}
                      <span aria-hidden="true">*</span>
                      <input
                        type="date"
                        required
                        min={obligacion.fechaEmision}
                        value={fechaManual}
                        onChange={(evento) =>
                          setFechaManual(evento.target.value)
                        }
                        disabled={guardando}
                      />
                    </label>
                  ) : (
                    <div className="campo programar-vencimientos__calculada">
                      Fecha de vencimiento calculada
                      <output>
                        {fechaCalculada
                          ? formatearFecha(fechaCalculada)
                          : 'Selecciona una condición reconocida'}
                      </output>
                    </div>
                  )}

                  <label className="campo programar-vencimientos__motivo">
                    Motivo{' '}
                    {motivoRequerido ? (
                      <span aria-hidden="true">*</span>
                    ) : (
                      <span className="texto-secundario">(opcional)</span>
                    )}
                    <textarea
                      rows={3}
                      required={motivoRequerido}
                      value={motivo}
                      onChange={(evento) => setMotivo(evento.target.value)}
                      disabled={guardando}
                      placeholder={
                        motivoRequerido
                          ? 'Explica la autorización o reprogramación'
                          : 'Si lo dejas vacío, se registra un motivo automático'
                      }
                    />
                  </label>
                </div>

                <p className="programar-vencimientos__resumen">
                  Fecha propuesta:{' '}
                  <strong>
                    {fechaPropuesta && esFechaCalendario(fechaPropuesta)
                      ? formatearFecha(fechaPropuesta)
                      : '—'}
                  </strong>
                  {' · '}
                  Tipo: <strong>{textoEstado(modoProgramacion)}</strong>
                </p>

                {errorFormulario && (
                  <p className="alerta alerta--error" role="alert">
                    {errorFormulario}
                  </p>
                )}
                {confirmacion && (
                  <p className="alerta alerta--exito" role="status">
                    {confirmacion}
                  </p>
                )}
                {avisoActualizacion && (
                  <p className="alerta alerta--advertencia" role="alert">
                    {avisoActualizacion}
                  </p>
                )}

                <div className="acciones">
                  <button
                    type="submit"
                    disabled={
                      guardando ||
                      cargandoListado ||
                      cargandoHistorial ||
                      !formularioValido
                    }
                  >
                    {guardando ? 'Guardando vencimiento…' : 'Guardar vencimiento'}
                  </button>
                </div>
              </form>

              <section className="programar-vencimientos__historial">
                <div className="resumen">
                  <h3>Historial de cambios</h3>
                  <button
                    type="button"
                    className="btn-secundario"
                    onClick={() =>
                      setClaveHistorialRevision((actual) => actual + 1)
                    }
                    disabled={cargandoHistorial || guardando}
                  >
                    Actualizar historial
                  </button>
                </div>
                {cargandoHistorial ? (
                  <p className="texto-secundario" role="status">
                    Consultando historial…
                  </p>
                ) : errorHistorial ? (
                  <p className="alerta alerta--error" role="alert">
                    No se pudo consultar el historial: {errorHistorial}
                  </p>
                ) : registrosHistorial.length === 0 ? (
                  <p className="estado-vacio">
                    Todavía no hay cambios de vencimiento registrados.
                  </p>
                ) : (
                  <div className="tabla-contenedor">
                    <table>
                      <thead>
                        <tr>
                          <th>Fecha del cambio</th>
                          <th>Condición</th>
                          <th>Vencimiento guardado</th>
                          <th>Tipo</th>
                          <th>Motivo</th>
                          <th>Responsable</th>
                        </tr>
                      </thead>
                      <tbody>
                        {registrosHistorial.map((registro) => (
                          <tr key={registro.idHistorial}>
                            <td>{formatearFechaHora(registro.fechaCambio)}</td>
                            <td>{textoCondicionPago(registro.condicionPago)}</td>
                            <td>
                              {formatearFecha(registro.fechaVencimiento)}
                            </td>
                            <td>
                              {registro.tipoProgramacion === 'CALCULADA'
                                ? 'Calculada'
                                : 'Autorizada manualmente'}
                            </td>
                            <td>{registro.motivo ? limpiarMensaje(registro.motivo) : '—'}</td>
                            <td>{registro.usuarioResponsable}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </>
          )}
        </section>
      )}
    </div>
  );
}
