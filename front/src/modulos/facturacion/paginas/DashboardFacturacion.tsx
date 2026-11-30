import { useEffect, useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useSesion } from '../../../contexto/SesionContext';
import { ErrorApi } from '../../../servicios/api/clienteHttp';
import { fechaHoy, formatearFecha, formatearFechaHora } from '../../../utilidades/fechas';
import { consultarKpi06, type FiltroKpi06 } from '../servicios/dashboardFacturacionApi';
import type { DashboardKpi06Api } from '../tipos';
import './DashboardFacturacion.css';

interface EstadoConsulta {
  clave: string;
  datos: DashboardKpi06Api | null;
  error: string;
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

function errorDe(fallo: unknown): string {
  if (fallo instanceof ErrorApi && fallo.estado === 403) {
    return 'Tu sesión no tiene permiso para consultar el dashboard de control de facturación.';
  }
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo consultar KPI-06.';
}

function formatoPorcentaje(valor: number): string {
  return `${new Intl.NumberFormat('es-BO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(valor)} %`;
}

export default function DashboardFacturacion() {
  const { usuario } = useSesion();
  const hoy = fechaHoy();
  const [filtro, setFiltro] = useState<FiltroKpi06>(() => ({
    fechaDesde: `${hoy.slice(0, 7)}-01`,
    fechaHasta: hoy,
    fechaCorte: hoy,
  }));
  const [revision, setRevision] = useState(0);
  const [verDetalle, setVerDetalle] = useState(false);
  const [consulta, setConsulta] = useState<EstadoConsulta>({
    clave: '',
    datos: null,
    error: '',
  });

  const valido =
    esFechaCalendario(filtro.fechaDesde) &&
    esFechaCalendario(filtro.fechaHasta) &&
    esFechaCalendario(filtro.fechaCorte) &&
    filtro.fechaDesde <= filtro.fechaHasta &&
    filtro.fechaHasta <= hoy &&
    filtro.fechaCorte <= hoy;
  const { fechaDesde, fechaHasta, fechaCorte } = filtro;
  const rolUsuario = usuario?.rol.trim() ?? '';
  const claveConsulta = [
    fechaDesde,
    fechaHasta,
    fechaCorte,
    rolUsuario,
    revision,
  ].join(':');
  const cargando = valido && consulta.clave !== claveConsulta;
  const datos =
    consulta.clave === claveConsulta ? consulta.datos : null;
  const error = consulta.clave === claveConsulta ? consulta.error : '';

  useEffect(() => {
    let vigente = true;
    if (!valido) return;

    void consultarKpi06({ fechaDesde, fechaHasta, fechaCorte }, rolUsuario)
      .then((resultado) => {
        if (!vigente) return;
        setConsulta({ clave: claveConsulta, datos: resultado, error: '' });
      })
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setConsulta({
          clave: claveConsulta,
          datos: null,
          error: errorDe(fallo),
        });
      });

    return () => {
      vigente = false;
    };
  }, [
    claveConsulta,
    fechaCorte,
    fechaDesde,
    fechaHasta,
    rolUsuario,
    valido,
  ]);

  function cambiarFiltro(campo: keyof FiltroKpi06, valor: string) {
    setFiltro((actual) => ({ ...actual, [campo]: valor }));
  }

  const porcentaje =
    datos?.totalFacturasEvaluadas === 0
      ? 'Sin datos'
      : datos
        ? formatoPorcentaje(datos.porcentajeConciliadas)
        : '—';

  return (
    <div className="dashboard-facturacion">
      <section
        className="tarjeta dashboard-facturacion__filtros"
        aria-label="Filtros de KPI-06"
      >
        <header className="dashboard-facturacion__encabezado">
          <div>
            <h2>Dashboard de control de facturación</h2>
            <p className="texto-secundario">
              KPI-06 · Facturas conciliadas correctamente
            </p>
          </div>
          <ClipboardCheck size={28} aria-hidden="true" />
        </header>

        <div className="dashboard-facturacion__fechas">
          <label className="campo">
            Desde
            <input
              type="date"
              value={filtro.fechaDesde}
              max={hoy}
              onChange={(evento) =>
                cambiarFiltro('fechaDesde', evento.target.value)
              }
            />
          </label>
          <label className="campo">
            Hasta
            <input
              type="date"
              value={filtro.fechaHasta}
              max={hoy}
              onChange={(evento) =>
                cambiarFiltro('fechaHasta', evento.target.value)
              }
            />
          </label>
          <label className="campo">
            Fecha de corte
            <input
              type="date"
              value={filtro.fechaCorte}
              max={hoy}
              onChange={(evento) =>
                cambiarFiltro('fechaCorte', evento.target.value)
              }
            />
          </label>
        </div>

        <div className="acciones">
          <button
            type="button"
            className="btn-secundario"
            onClick={() => setRevision((actual) => actual + 1)}
            disabled={!valido || cargando}
          >
            Actualizar dashboard
          </button>
        </div>

        <p className="texto-secundario">
          El backend consolida las evaluaciones vigentes al corte y devuelve
          tanto el KPI como su desglose. La vista no calcula el indicador sobre
          datos parciales.
        </p>
        {!valido && (
          <p className="alerta alerta--error" role="alert">
            Revisa las fechas: el período debe ser válido, Hasta no puede ser
            anterior a Desde ni posterior a hoy, y la fecha de corte no puede
            superar hoy.
          </p>
        )}
      </section>

      {cargando && (
        <p className="texto-secundario" role="status">
          Consultando KPI-06 y las evaluaciones vigentes…
        </p>
      )}

      {!cargando && error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}

      {!cargando && !error && datos && (
        <>
          {datos.semaforo === 'SIN_DATOS' ? (
            <p className="estado-vacio">
              No hay resultados vigentes de matching entre el{' '}
              {formatearFecha(datos.fechaDesde ?? filtro.fechaDesde)} y el{' '}
              {formatearFecha(datos.fechaHasta ?? filtro.fechaHasta)} al corte
              del {formatearFecha(datos.fechaCorte)}.
            </p>
          ) : (
            <section
              className={`tarjeta dashboard-facturacion__kpi dashboard-facturacion__kpi--${datos.semaforo.toLowerCase()}`}
              aria-label="Resultado de KPI-06"
            >
              <header>
                <span className="texto-secundario">{datos.codigoKpi}</span>
                <span className="etiqueta">
                  {datos.semaforo.replace('_', ' ')}
                </span>
              </header>
              <h3>{datos.nombreKpi}</h3>
              <p className="dashboard-facturacion__valor">{porcentaje}</p>
              <div className="dashboard-facturacion__resumen">
                <p>
                  <strong>
                    {datos.facturasConciliadasCorrectamente}
                  </strong>{' '}
                  facturas conciliadas correctamente de{' '}
                  <strong>{datos.totalFacturasEvaluadas}</strong> evaluadas
                </p>
                <p>
                  {datos.facturasConDiferencias} con diferencias · Meta{' '}
                  {formatoPorcentaje(datos.metaPorcentaje)}
                  {datos.cumpleMeta ? ' · Meta alcanzada' : ''}
                </p>
                <p>
                  Período {formatearFecha(datos.fechaDesde ?? filtro.fechaDesde)}{' '}
                  al {formatearFecha(datos.fechaHasta ?? filtro.fechaHasta)} ·
                  corte {formatearFecha(datos.fechaCorte)}
                </p>
              </div>
              <p className="texto-secundario">{datos.interpretacion}</p>
              {datos.evaluacionesHistoricasDescartadasPorVigencia > 0 && (
                <p className="texto-secundario">
                  Evaluaciones históricas descartadas por vigencia:{' '}
                  {datos.evaluacionesHistoricasDescartadasPorVigencia}.
                </p>
              )}
              <button
                type="button"
                className="btn-secundario"
                aria-expanded={verDetalle}
                aria-controls="detalle-kpi-06"
                onClick={() => setVerDetalle((actual) => !actual)}
              >
                {verDetalle
                  ? 'Cerrar detalle de facturas'
                  : 'Abrir detalle de facturas evaluadas'}
              </button>
            </section>
          )}

          {datos.semaforo === 'SIN_DATOS' && (
            <section className="tarjeta dashboard-facturacion__sin-datos">
              <h3>
                KPI-06 · Facturas conciliadas correctamente: Sin datos
              </h3>
              <p>
                {datos.facturasConciliadasCorrectamente} facturas conciliadas
                correctamente de {datos.totalFacturasEvaluadas} evaluadas.
              </p>
              <p>
                Período {formatearFecha(datos.fechaDesde ?? filtro.fechaDesde)}{' '}
                al {formatearFecha(datos.fechaHasta ?? filtro.fechaHasta)} ·
                corte {formatearFecha(datos.fechaCorte)}.
              </p>
              <p>
                El backend no encontró evaluaciones vigentes para este período
                y corte. No se interpreta el resultado como un porcentaje
                calculado sobre cero facturas.
              </p>
              <p className="texto-secundario">{datos.interpretacion}</p>
            </section>
          )}

          {verDetalle && datos.totalFacturasEvaluadas > 0 && (
            <section
              className="tarjeta dashboard-facturacion__detalle"
              id="detalle-kpi-06"
              aria-label="Facturas incluidas en KPI-06"
            >
              <h3>Facturas evaluadas incluidas en KPI-06</h3>
              <p className="texto-secundario">
                Una evaluación vigente por factura al corte del{' '}
                {formatearFecha(datos.fechaCorte)}. Las filas corresponden al
                mismo período y respuesta consolidada del indicador.
              </p>
              <div className="tabla-contenedor">
                <table>
                  <thead>
                    <tr>
                      <th>Factura</th>
                      <th>Proveedor</th>
                      <th>Resultado de matching</th>
                      <th>Estado de conciliación</th>
                      <th>Fecha de evaluación</th>
                      <th>Evaluación vigente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.detalleFacturas.map((factura) => (
                      <tr
                        key={`${factura.idFactura}-${factura.idValidacionVigente}`}
                      >
                        <td>
                          <strong>{factura.numeroFactura}</strong>
                          <div className="texto-secundario">
                            Factura #{factura.idFactura} · Orden #
                            {factura.idOrden}
                          </div>
                        </td>
                        <td>
                          {factura.razonSocialProveedor}
                          <div className="texto-secundario">
                            Proveedor #{factura.idProveedor}
                          </div>
                        </td>
                        <td>
                          {factura.estadoMatching}
                          {factura.detalleDiferencia &&
                            factura.estadoMatching !== 'CONFORME' && (
                              <div className="texto-secundario">
                                {factura.detalleDiferencia}
                              </div>
                            )}
                        </td>
                        <td>
                          <span
                            className={
                              factura.conciliadaCorrectamente
                                ? 'etiqueta etiqueta--exito'
                                : 'etiqueta etiqueta--advertencia'
                            }
                          >
                            {factura.conciliadaCorrectamente
                              ? 'Conciliada correctamente'
                              : 'Con diferencias'}
                          </span>
                        </td>
                        <td>
                          {formatearFechaHora(
                            factura.fechaEvaluacionVigente,
                          )}
                        </td>
                        <td>
                          Validación #{factura.idValidacionVigente}
                          {factura.versionVigente !== null &&
                            ` · Versión ${factura.versionVigente}`}
                        </td>
                      </tr>
                    ))}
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
