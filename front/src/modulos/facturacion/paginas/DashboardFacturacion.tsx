import { useEffect, useState } from 'react';
import { CalendarDays, ChevronRight, FileCheck2 } from 'lucide-react';
import { Aparecer, DonaAnimada, NumeroAnimado } from '../componentes/animaciones';
import { useSesion } from '../../../contexto/SesionContext';
import { ErrorApi } from '../../../servicios/api/clienteHttp';
import { fechaHoy, formatearFecha, sumarDias } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { consultarKpi06 } from '../servicios/dashboardFacturacionApi';
import type { DashboardKpi06Api, SemaforoKpi06 } from '../tipos';
import './DashboardFacturacion.css';

type Rango = 'hoy' | 'semana' | 'mes' | 'trimestre' | 'personalizado';

const RANGOS: { id: Exclude<Rango, 'personalizado'>; etiqueta: string; dias: number }[] = [
  { id: 'hoy', etiqueta: 'Hoy', dias: 0 },
  { id: 'semana', etiqueta: 'Última semana', dias: 6 },
  { id: 'mes', etiqueta: 'Último mes', dias: 29 },
  { id: 'trimestre', etiqueta: 'Último trimestre', dias: 89 },
];

const SEMAFORO: Record<SemaforoKpi06, { clase: string; texto: string }> = {
  VERDE: { clase: 'verde', texto: 'Cumple la meta' },
  AMARILLO: { clase: 'amarillo', texto: 'Existen diferencias que requieren revisión' },
  ROJO: { clase: 'rojo', texto: 'Alto nivel de inconsistencias' },
  SIN_DATOS: { clase: 'sin-datos', texto: 'Sin facturas evaluadas en el periodo' },
};

const VISIBLES = 5;
const formato = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });
const porcentaje = (valor: number) => `${formato.format(valor)}%`;
const ETIQUETA_RANGO: Record<Rango, string> = {
  hoy: 'Hoy',
  semana: 'Última semana',
  mes: 'Último mes',
  trimestre: 'Último trimestre',
  personalizado: 'Personalizado',
};

function mensajeError(fallo: unknown): string {
  if (fallo instanceof ErrorApi && fallo.estado === 403) {
    return 'Tu usuario no tiene permiso para consultar el control de facturación.';
  }
  if (fallo instanceof ErrorApi && fallo.estado === 0) {
    return 'No se pudo conectar con Facturación. Intenta nuevamente en unos momentos.';
  }
  return 'No se pudo consultar el control de facturación.';
}

/** SCRUM-690 · Dashboard de control de facturación (KPI-06: facturas conciliadas correctamente). */
export default function DashboardFacturacion() {
  const { usuario } = useSesion();
  const hoy = fechaHoy();
  const [rango, setRango] = useState<Rango>('mes');
  const [periodo, setPeriodo] = useState({ desde: sumarDias(hoy, -29), hasta: hoy });
  const [verTodas, setVerTodas] = useState(false);

  const valido = periodo.desde !== '' && periodo.hasta !== '' && periodo.desde <= periodo.hasta && periodo.hasta <= hoy;
  const rol = usuario?.rol ?? '';
  const clave = `${periodo.desde}|${periodo.hasta}|${rol}`;
  const [consulta, setConsulta] = useState<{ clave: string; datos: DashboardKpi06Api | null; error: string }>({
    clave: '',
    datos: null,
    error: '',
  });

  useEffect(() => {
    if (!valido || !rol) return;
    let vigente = true;
    consultarKpi06({ fechaDesde: periodo.desde, fechaHasta: periodo.hasta, fechaCorte: periodo.hasta }, rol)
      .then((datos) => vigente && setConsulta({ clave, datos, error: '' }))
      .catch((fallo: unknown) => vigente && setConsulta({ clave, datos: null, error: mensajeError(fallo) }));
    return () => {
      vigente = false;
    };
    // La clave resume periodo y rol.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido, clave]);

  const cargando = valido && consulta.clave !== clave;
  const datos = valido && !cargando ? consulta.datos : null;
  const error = valido && !cargando ? consulta.error : '';

  const elegirRango = (id: Rango) => {
    setRango(id);
    setVerTodas(false);
    const opcion = RANGOS.find((item) => item.id === id);
    if (opcion) setPeriodo({ desde: sumarDias(hoy, -opcion.dias), hasta: hoy });
  };
  const cambiarFecha = (campo: 'desde' | 'hasta', valor: string) => {
    setRango('personalizado');
    setPeriodo((actual) => ({ ...actual, [campo]: valor }));
  };

  const semaforo = datos ? SEMAFORO[datos.semaforo] : SEMAFORO.SIN_DATOS;
  const valor = datos?.porcentajeConciliadas ?? 0;
  // Observadas primero; luego las conciliadas.
  const facturas = datos
    ? [...datos.detalleFacturas].sort((a, b) => Number(a.conciliadaCorrectamente) - Number(b.conciliadaCorrectamente))
    : [];
  const visibles = verTodas ? facturas : facturas.slice(0, VISIBLES);

  return (
    <div className="dashboard-facturacion">
      <div className="dashboard-facturacion__barra">
        <p className="texto-secundario">
          Facturas comparadas con su orden de compra y su recepción entre el {formatearFecha(periodo.desde)} y el{' '}
          {formatearFecha(periodo.hasta)}.
        </p>
        <label className="dashboard-facturacion__periodo">
          <CalendarDays size={16} aria-hidden="true" />
          <span className="sr-solo">Periodo</span>
          <select value={rango} onChange={(e) => elegirRango(e.target.value as Rango)} aria-label="Periodo">
            {(Object.keys(ETIQUETA_RANGO) as Rango[]).map((id) => (
              <option key={id} value={id}>
                {ETIQUETA_RANGO[id]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {rango === 'personalizado' && (
        <Aparecer className="tarjeta dashboard-facturacion__fechas">
          <label className="campo">
            Desde
            <input type="date" value={periodo.desde} max={hoy} onChange={(e) => cambiarFecha('desde', e.target.value)} />
          </label>
          <label className="campo">
            Hasta
            <input type="date" value={periodo.hasta} max={hoy} onChange={(e) => cambiarFecha('hasta', e.target.value)} />
          </label>
        </Aparecer>
      )}

      {!valido && (
        <p className="alerta alerta--error" role="alert">
          Selecciona fechas válidas: Desde debe ser anterior o igual a Hasta, y Hasta no puede superar hoy.
        </p>
      )}
      {cargando && <div className="dashboard-facturacion__cargando" aria-label="Cargando" />}
      {error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}

      {datos && (
        <>
          <Aparecer orden={0}>
            <article className={`tarjeta animacion-elevar dashboard-facturacion__kpi dashboard-facturacion__kpi--${semaforo.clase}`}>
              <div className="dashboard-facturacion__kpi-texto">
                <h3>Facturas conciliadas</h3>
                <p className="dashboard-facturacion__valor">
                  {datos.totalFacturasEvaluadas ? <NumeroAnimado valor={valor} porcentaje /> : '—'}
                </p>
                <p className="dashboard-facturacion__meta">
                  <span className="dashboard-facturacion__punto animacion-latido" aria-hidden="true" />
                  Meta: ≥ {porcentaje(datos.metaPorcentaje)}
                  <span className="texto-secundario"> · {semaforo.texto}</span>
                </p>
                <p className="texto-secundario">
                  <NumeroAnimado valor={datos.facturasConciliadasCorrectamente} /> de{' '}
                  <NumeroAnimado valor={datos.totalFacturasEvaluadas} /> facturas coinciden con su orden y su recepción.
                </p>
              </div>
              <span className="dashboard-facturacion__icono">
                <FileCheck2 size={44} aria-hidden="true" />
              </span>
            </article>
          </Aparecer>

          {datos.totalFacturasEvaluadas === 0 ? (
            <Aparecer orden={1}>
              <p className="estado-vacio">No hay facturas evaluadas en este periodo.</p>
            </Aparecer>
          ) : (
            <div className="dashboard-facturacion__paneles">
              <Aparecer orden={1} className="tarjeta animacion-elevar dashboard-facturacion__panel">
                <h3>Estado de conciliación</h3>
                <div className="dashboard-facturacion__dona-contenedor">
                  <DonaAnimada valor={valor} etiqueta="Conciliadas" descripcion={`${porcentaje(valor)} de facturas conciliadas`} />
                </div>
                <ul className="dashboard-facturacion__leyenda">
                  <li>
                    <span className="dashboard-facturacion__muestra dashboard-facturacion__muestra--conciliada" />
                    Conciliadas <strong>{datos.facturasConciliadasCorrectamente}</strong>
                  </li>
                  <li>
                    <span className="dashboard-facturacion__muestra" />
                    Observadas <strong>{datos.facturasConDiferencias}</strong>
                  </li>
                </ul>
              </Aparecer>

              <Aparecer orden={2} className="tarjeta animacion-elevar dashboard-facturacion__panel">
                <h3>Facturas observadas</h3>
                <div className="tabla-contenedor">
                  <table className="dashboard-facturacion__tabla">
                    <thead>
                      <tr>
                        <th>N.º factura</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibles.map((factura, indice) => (
                        <tr key={factura.idFactura} style={{ animationDelay: `${200 + indice * 70}ms` }}>
                          <td>
                            <strong>{factura.numeroFactura}</strong>
                            <span className="dashboard-facturacion__sub">
                              {factura.razonSocialProveedor}
                              {factura.montoTotal !== null && ` · ${moneda(factura.montoTotal)}`}
                            </span>
                          </td>
                          <td>
                            <span className="dashboard-facturacion__estado">
                              <span
                                className={`dashboard-facturacion__punto-estado ${
                                  factura.conciliadaCorrectamente ? 'dashboard-facturacion__punto-estado--ok' : ''
                                }`}
                                aria-hidden="true"
                              />
                              {factura.conciliadaCorrectamente ? 'Sin diferencias' : 'Con diferencias'}
                            </span>
                            {!factura.conciliadaCorrectamente && (
                              <span className="dashboard-facturacion__sub">{factura.detalleDiferencia}</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {facturas.length > VISIBLES && (
                  <button type="button" className="dashboard-facturacion__ver-mas" onClick={() => setVerTodas(!verTodas)}>
                    {verTodas ? 'Ver menos' : 'Ver más'} <ChevronRight size={16} aria-hidden="true" />
                  </button>
                )}
              </Aparecer>
            </div>
          )}
        </>
      )}
    </div>
  );
}
