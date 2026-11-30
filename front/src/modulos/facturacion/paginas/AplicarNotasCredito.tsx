import { useEffect, useMemo, useState } from 'react';
import { useCompras } from '../../../estado/useCompras';
import { notificarMensaje } from '../../../estado/almacenCompras';
import { useSesion } from '../../../contexto/SesionContext';
import { formatearFecha, formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import {
  aplicarNotaCreditoBackend,
  confirmarAplicacionEnHistorial,
  consultarHistorialAjustesObligacion,
} from '../servicios/aplicacionNotaCreditoApi';
import type {
  AplicacionNotaCreditoApi,
  HistorialAjustesObligacionApi,
  NotaAjusteObligacionApi,
} from '../tipos';
import './AplicarNotasCredito.css';

interface ResultadoConsultas {
  clave: string;
  historiales: Map<number, HistorialAjustesObligacionApi>;
  errores: Map<number, string>;
}

interface ElegibilidadAplicacion {
  aplicable: boolean;
  estado: string;
  razon: string;
  importeDisponible: number;
  saldoPrevisto: number | null;
  movimiento?: AplicacionNotaCreditoApi;
}

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo completar la operación con Facturación.';
}

function evaluarAplicacion(
  historial: HistorialAjustesObligacionApi,
  nota: NotaAjusteObligacionApi,
  proveedorLocal?: number,
): ElegibilidadAplicacion {
  const movimiento = historial.movimientosFinancieros.find(
    (item) => item.idNota === nota.idNota,
  );
  if (movimiento) {
    return {
      aplicable: false,
      estado: 'Aplicada',
      razon: '',
      importeDisponible: 0,
      saldoPrevisto: historial.permisoVerSaldo
        ? movimiento.saldoNuevo
        : null,
      movimiento,
    };
  }
  if (nota.estado === 'APLICADA') {
    return {
      aplicable: false,
      estado: 'Aplicada',
      razon:
        'El backend indica que la nota fue aplicada, pero el historial no incluye su movimiento. No se repetirá la aplicación.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (nota.estado === 'ANULADA') {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon: 'La nota de crédito está anulada.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (nota.estado === 'PENDIENTE') {
    return {
      aplicable: false,
      estado: 'Pendiente de validación',
      razon: 'La nota debe ser validada por el backend antes de aplicarse.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (nota.aplicadaEnSaldo) {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon:
        'El backend marca la nota como aplicada, pero no existe su movimiento. Actualiza el historial antes de continuar.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (proveedorLocal !== undefined && proveedorLocal !== historial.idProveedor) {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon:
        'El proveedor de la factura local no coincide con el proveedor de la obligación en backend.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (!historial.permisoVerSaldo || historial.saldoResultante === null) {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon: 'El backend no autorizó la consulta del saldo de esta obligación.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (
    historial.estadoFactura === 'ANULADA' ||
    historial.estadoFactura === 'SALDADA' ||
    historial.saldoResultante <= 0
  ) {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon: 'La obligación no tiene saldo ajustable.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }
  if (nota.monto > historial.saldoResultante) {
    return {
      aplicable: false,
      estado: 'No aplicable',
      razon:
        'El importe de la nota supera el saldo. El backend aplica la nota completa; no se permite una aplicación parcial.',
      importeDisponible: 0,
      saldoPrevisto: null,
    };
  }

  return {
    aplicable: true,
    estado: 'Validada · pendiente de aplicación',
    razon: '',
    importeDisponible: nota.monto,
    saldoPrevisto:
      Math.round((historial.saldoResultante - nota.monto) * 100) / 100,
  };
}

function etiquetaEstado(estado: string): string {
  if (estado === 'Aplicada' || estado === 'Validada · pendiente de aplicación') {
    return 'etiqueta etiqueta--exito';
  }
  if (estado === 'Pendiente de validación') return 'etiqueta etiqueta--info';
  return 'etiqueta etiqueta--error';
}

export default function AplicarNotasCredito() {
  const compras = useCompras();
  const { usuario } = useSesion();
  const [revision, setRevision] = useState(0);
  const [consultas, setConsultas] = useState<ResultadoConsultas>({
    clave: '',
    historiales: new Map(),
    errores: new Map(),
  });
  const [notasEnAplicacion, setNotasEnAplicacion] = useState<Set<number>>(
    () => new Set(),
  );
  const [erroresAplicacion, setErroresAplicacion] = useState<
    Map<number, string>
  >(() => new Map());
  const [notaAConfirmar, setNotaAConfirmar] = useState<number | null>(null);

  const idsFacturas = useMemo(
    () =>
      Array.from(
        new Set(compras.facturas.map((factura) => factura.idFactura)),
      ).sort((a, b) => a - b),
    [compras.facturas],
  );
  const claveConsulta = `${idsFacturas.join(',')}:${revision}:${usuario?.rol ?? ''}`;
  const cargando = idsFacturas.length > 0 && consultas.clave !== claveConsulta;

  useEffect(() => {
    let vigente = true;
    if (idsFacturas.length === 0) return;

    void Promise.all(
      idsFacturas.map(async (idFactura) => {
        try {
          return {
            idFactura,
            historial: await consultarHistorialAjustesObligacion(
              idFactura,
              usuario?.rol ?? '',
            ),
            error: '',
          };
        } catch (fallo) {
          return {
            idFactura,
            historial: null,
            error: errorDe(fallo),
          };
        }
      }),
    ).then((resultados) => {
      if (!vigente) return;
      const historiales = new Map<number, HistorialAjustesObligacionApi>();
      const errores = new Map<number, string>();
      const notasAplicadas = new Set<number>();
      for (const resultado of resultados) {
        if (resultado.historial) {
          historiales.set(resultado.idFactura, resultado.historial);
          resultado.historial.notasCredito.forEach((nota) => {
            if (
              nota.estado === 'APLICADA' ||
              resultado.historial?.movimientosFinancieros.some(
                (movimiento) => movimiento.idNota === nota.idNota,
              )
            ) {
              notasAplicadas.add(nota.idNota);
            }
          });
        } else {
          errores.set(resultado.idFactura, resultado.error);
        }
      }
      setConsultas({ clave: claveConsulta, historiales, errores });
      setErroresAplicacion((actuales) => {
        const siguientes = new Map(actuales);
        notasAplicadas.forEach((idNota) => siguientes.delete(idNota));
        return siguientes;
      });
    });

    return () => {
      vigente = false;
    };
  }, [claveConsulta, idsFacturas, usuario?.rol]);

  const obligaciones = Array.from(consultas.historiales.values())
    .filter((historial) => historial.notasCredito.length > 0)
    .sort((primero, segundo) => primero.idFactura - segundo.idFactura);

  async function confirmarAplicacion(
    historial: HistorialAjustesObligacionApi,
    nota: NotaAjusteObligacionApi,
  ) {
    const proveedorLocal = compras.facturas.find(
      (factura) => factura.idFactura === historial.idFactura,
    )?.idProveedor;
    const elegibilidad = evaluarAplicacion(historial, nota, proveedorLocal);
    if (
      !elegibilidad.aplicable ||
      cargando ||
      notasEnAplicacion.size > 0
    ) {
      return;
    }

    setNotaAConfirmar(null);
    setNotasEnAplicacion((actuales) => new Set(actuales).add(nota.idNota));
    setErroresAplicacion((actuales) => {
      const siguientes = new Map(actuales);
      siguientes.delete(nota.idNota);
      return siguientes;
    });

    try {
      const aplicacion = await aplicarNotaCreditoBackend(
        {
          idNota: nota.idNota,
          ...(usuario?.nombre
            ? { usuarioResponsable: usuario.nombre }
            : {}),
        },
        historial.idFactura,
      );

      try {
        const actualizado = await consultarHistorialAjustesObligacion(
          historial.idFactura,
          usuario?.rol ?? '',
        );
        confirmarAplicacionEnHistorial(aplicacion, actualizado);
        setConsultas((actuales) => ({
          ...actuales,
          clave: claveConsulta,
          historiales: new Map(actuales.historiales).set(
            historial.idFactura,
            actualizado,
          ),
        }));
        notificarMensaje(
          aplicacion.idempotente
            ? `La nota ${nota.numeroNota} ya estaba aplicada. Se recuperó el movimiento existente.`
            : `La nota ${nota.numeroNota} fue aplicada y el saldo se actualizó.`,
          'exito',
        );
      } catch (fallo) {
        const mensaje = `El backend confirmó el movimiento #${aplicacion.idMovimiento}, pero no se pudo confirmar el saldo actualizado: ${errorDe(fallo)} Actualiza el historial; reintentar la misma nota es idempotente.`;
        setErroresAplicacion((actuales) =>
          new Map(actuales).set(nota.idNota, mensaje),
        );
        setRevision((actual) => actual + 1);
        notificarMensaje(mensaje, 'error');
      }
    } catch (fallo) {
      const mensaje = errorDe(fallo);
      setErroresAplicacion((actuales) =>
        new Map(actuales).set(nota.idNota, mensaje),
      );
      notificarMensaje(mensaje, 'error');
    } finally {
      setNotasEnAplicacion((actuales) => {
        const siguientes = new Set(actuales);
        siguientes.delete(nota.idNota);
        return siguientes;
      });
    }
  }

  return (
    <div className="aplicar-notas-credito">
      <section className="tarjeta">
        <h2>Aplicar notas de crédito validadas</h2>
        <p>
          La lista y el saldo provienen del historial del backend. Solo se
          habilita la aplicación completa de una nota validada cuando el
          proveedor coincide y el saldo cubre su importe.
        </p>
        <p className="aplicar-notas-credito__aviso">
          La confirmación no descuenta el saldo localmente. El saldo y el
          movimiento se muestran como definitivos únicamente después de que el
          backend confirme la aplicación y el historial actualizado.
        </p>
        <button
          type="button"
          className="btn-secundario"
          onClick={() => setRevision((actual) => actual + 1)}
          disabled={cargando || notasEnAplicacion.size > 0}
        >
          Actualizar obligaciones y movimientos
        </button>
      </section>

      {cargando && (
        <p className="texto-secundario" role="status">
          Consultando saldos, notas y movimientos del backend…
        </p>
      )}

      {consultas.errores.size > 0 && (
        <section className="alerta alerta--error" role="alert">
          <strong>No fue posible consultar algunas obligaciones.</strong>
          <ul>
            {Array.from(consultas.errores, ([idFactura, mensaje]) => (
              <li key={idFactura}>
                Factura #{idFactura}: {mensaje}
              </li>
            ))}
          </ul>
        </section>
      )}

      {erroresAplicacion.size > 0 && (
        <section className="alerta alerta--error" role="alert">
          <strong>No se pudo completar o verificar la aplicación.</strong>
          <ul>
            {Array.from(erroresAplicacion, ([idNota, mensaje]) => (
              <li key={idNota}>
                Nota #{idNota}: {mensaje}
              </li>
            ))}
          </ul>
        </section>
      )}

      {obligaciones.map((historial) => {
        const facturaLocal = compras.facturas.find(
          (factura) => factura.idFactura === historial.idFactura,
        );
        return (
          <article
            className="tarjeta aplicar-notas-credito__obligacion"
            key={historial.idFactura}
          >
            <header className="resumen">
              <div>
                <h3>
                  Obligación {historial.numeroFactura} ·{' '}
                  {historial.razonSocialProveedor}
                </h3>
                <p className="texto-secundario">
                  Proveedor #{historial.idProveedor} · Orden #{historial.idOrden}
                  {facturaLocal &&
                    ` · Factura local ${facturaLocal.numeroFactura}`}
                </p>
              </div>
              <span className="etiqueta etiqueta--info">
                {historial.estadoFactura}
              </span>
            </header>

            <dl className="aplicar-notas-credito__datos-obligacion">
              <div>
                <dt>Emisión de factura</dt>
                <dd>{formatearFecha(historial.fechaEmision)}</dd>
              </div>
              <div>
                <dt>Importe original</dt>
                <dd>{moneda(historial.montoOriginalFactura)}</dd>
              </div>
              <div>
                <dt>Saldo actual confirmado</dt>
                <dd>
                  {historial.permisoVerSaldo &&
                  historial.saldoResultante !== null
                    ? moneda(historial.saldoResultante)
                    : 'No disponible por permisos'}
                </dd>
              </div>
              <div>
                <dt>Notas aplicadas</dt>
                <dd>{moneda(historial.totalNotasAplicadas)}</dd>
              </div>
              <div>
                <dt>Notas pendientes/validadas</dt>
                <dd>{moneda(historial.totalNotasPendientesPorAplicar)}</dd>
              </div>
            </dl>

            <div className="tabla-contenedor">
              <table className="aplicar-notas-credito__tabla">
                <thead>
                  <tr>
                    <th>Nota</th>
                    <th>Fecha</th>
                    <th>Importe</th>
                    <th>Saldo</th>
                    <th>Disponible</th>
                    <th>Aplicación</th>
                    <th>Saldo resultante del movimiento</th>
                    <th>Estado</th>
                    <th>Acción / movimiento</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.notasCredito.map((nota) => {
                    const elegibilidad = evaluarAplicacion(
                      historial,
                      nota,
                      facturaLocal?.idProveedor,
                    );
                    const confirmando = notaAConfirmar === nota.idNota;
                    const enAplicacion = notasEnAplicacion.has(nota.idNota);

                    return (
                      <tr key={nota.idNota}>
                        <td>
                          <strong>{nota.numeroNota}</strong>
                          <div className="texto-secundario">
                            Nota #{nota.idNota}
                            {nota.idDevolucion !== null &&
                              ` · Devolución #${nota.idDevolucion}`}
                          </div>
                          {nota.motivo && (
                            <div className="texto-secundario">{nota.motivo}</div>
                          )}
                        </td>
                        <td>{formatearFecha(nota.fechaNota)}</td>
                        <td>{moneda(nota.monto)}</td>
                        <td>
                          {historial.permisoVerSaldo &&
                          historial.saldoResultante !== null
                            ? moneda(historial.saldoResultante)
                            : 'No disponible'}
                        </td>
                        <td>{moneda(elegibilidad.importeDisponible)}</td>
                        <td>
                          {elegibilidad.aplicable || elegibilidad.movimiento
                            ? moneda(
                                elegibilidad.movimiento?.montoDescontado ??
                                  nota.monto,
                              )
                            : '—'}
                        </td>
                        <td>
                          {elegibilidad.saldoPrevisto === null
                            ? '—'
                            : moneda(elegibilidad.saldoPrevisto)}
                        </td>
                        <td>
                          <span className={etiquetaEstado(elegibilidad.estado)}>
                            {elegibilidad.estado}
                          </span>
                          {elegibilidad.razon && (
                            <p className="aplicar-notas-credito__razon">
                              {elegibilidad.razon}
                            </p>
                          )}
                        </td>
                        <td>
                          {elegibilidad.movimiento ? (
                            <dl className="aplicar-notas-credito__movimiento">
                              <div>
                                <dt>Movimiento</dt>
                                <dd>#{elegibilidad.movimiento.idMovimiento}</dd>
                              </div>
                              <div>
                                <dt>Fecha</dt>
                                <dd>
                                  {formatearFechaHora(
                                    elegibilidad.movimiento.fechaAplicacion,
                                  )}
                                </dd>
                              </div>
                              {historial.permisoVerSaldo && (
                                <>
                                  <div>
                                    <dt>Saldo anterior</dt>
                                    <dd>
                                      {moneda(
                                        elegibilidad.movimiento.saldoAnterior,
                                      )}
                                    </dd>
                                  </div>
                                  <div>
                                    <dt>Saldo después del movimiento</dt>
                                    <dd>
                                      {moneda(
                                        elegibilidad.movimiento.saldoNuevo,
                                      )}
                                    </dd>
                                  </div>
                                </>
                              )}
                              {elegibilidad.movimiento.idempotente && (
                                <div>
                                  <dt>Reintento</dt>
                                  <dd>Se reutilizó el movimiento existente.</dd>
                                </div>
                              )}
                            </dl>
                          ) : (
                            <>
                              {elegibilidad.aplicable && (
                                <button
                                  type="button"
                                  disabled={
                                    cargando || notasEnAplicacion.size > 0
                                  }
                                  onClick={() =>
                                    setNotaAConfirmar(nota.idNota)
                                  }
                                >
                                  {enAplicacion
                                    ? 'Aplicando…'
                                    : 'Aplicar nota'}
                                </button>
                              )}
                              {confirmando && elegibilidad.aplicable && (
                                <section className="aplicar-notas-credito__confirmacion">
                                  <p>
                                    ¿Confirmas aplicar {moneda(nota.monto)} de la
                                    nota {nota.numeroNota} a la obligación{' '}
                                    {historial.numeroFactura}? El saldo pasaría
                                    de{' '}
                                    {moneda(historial.saldoResultante ?? 0)} a{' '}
                                    {moneda(elegibilidad.saldoPrevisto ?? 0)}.
                                  </p>
                                  <div className="acciones">
                                    <button
                                      type="button"
                                      disabled={
                                        notasEnAplicacion.size > 0 || cargando
                                      }
                                      onClick={() =>
                                        void confirmarAplicacion(
                                          historial,
                                          nota,
                                        )
                                      }
                                    >
                                      Confirmar aplicación
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-secundario"
                                      disabled={enAplicacion}
                                      onClick={() =>
                                        setNotaAConfirmar(null)
                                      }
                                    >
                                      Cancelar
                                    </button>
                                  </div>
                                </section>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </article>
        );
      })}

      {!cargando &&
        obligaciones.length === 0 &&
        consultas.errores.size === 0 &&
        (idsFacturas.length === 0 ? (
          <p className="estado-vacio">
            No hay facturas disponibles para consultar notas de crédito.
          </p>
        ) : (
          <p className="estado-vacio">
            No hay notas de crédito registradas en backend para las facturas
            consultadas.
          </p>
        ))}
    </div>
  );
}
