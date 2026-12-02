import { useState } from 'react';
import { Award, CheckCircle2, Lock } from 'lucide-react';
import { useSesion } from '../../../contexto/SesionContext';
import { useCompras } from '../../../estado/useCompras';
import { fechaHoy, formatearFecha, sumarDias } from '../../../utilidades/fechas';
import {
  calcularIndicadoresRecepcion,
  METAS,
  periodoRecepcionValido,
  type PeriodoRecepcion,
  type ResumenAgrupado,
  type Semaforo,
  type TipoNoConformidad,
} from '../servicios/indicadoresRecepcionCalidad';
import { Aparecer, BarraAnimada, DonaAnimada, NumeroAnimado } from '../componentes/animaciones';
import './DashboardRecepcionCalidad.css';

/** Roles con permiso de almacén para consultar este dashboard. */
const ROLES_CON_PERMISO = ['Encargado de Recepción', 'Administrador de Compras', 'Gerente', 'Auditor'];

type Rango = 'hoy' | 'semana' | 'mes' | 'trimestre' | 'personalizado';

const RANGOS: { id: Exclude<Rango, 'personalizado'>; etiqueta: string; dias: number }[] = [
  { id: 'hoy', etiqueta: 'Hoy', dias: 0 },
  { id: 'semana', etiqueta: 'Última semana', dias: 6 },
  { id: 'mes', etiqueta: 'Último mes', dias: 29 },
  { id: 'trimestre', etiqueta: 'Último trimestre', dias: 89 },
];

const TEXTO_SEMAFORO: Record<Semaforo, string> = {
  verde: 'Cumple la meta',
  amarillo: 'Requiere seguimiento',
  rojo: 'Requiere acciones correctivas',
  'sin-datos': 'Sin datos en el periodo',
};

const CLASE_TIPO: Record<TipoNoConformidad, string> = {
  Faltante: 'etiqueta etiqueta--advertencia',
  Exceso: 'etiqueta etiqueta--advertencia',
  'Producto no ordenado': 'etiqueta etiqueta--error',
  'Rechazo en inspección': 'etiqueta etiqueta--error',
};

const formato = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });
const mostrar = (valor: number | null) => (valor === null ? '—' : `${formato.format(valor)}%`);

function TablaAgrupada({ titulo, columna, filas }: { titulo: string; columna: string; filas: ResumenAgrupado[] }) {
  return (
    <section className="tarjeta dashboard-recepcion__panel">
      <h3>{titulo}</h3>
      <div className="tabla-contenedor">
        <table>
          <thead>
            <tr>
              <th>{columna}</th>
              <th>Líneas</th>
              <th>Conformes</th>
              <th>Recibidas</th>
              <th>Aceptadas</th>
              <th>% aceptado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((fila) => (
              <tr key={fila.clave}>
                <td>{fila.clave}</td>
                <td>{fila.lineas}</td>
                <td>
                  {fila.conformes} <span className="texto-secundario">({mostrar(fila.porcentajeConformes)})</span>
                </td>
                <td>{fila.recibidas}</td>
                <td>{fila.aceptadas}</td>
                <td>
                  <span className="dashboard-recepcion__barra-mini" aria-hidden="true">
                    <span style={{ width: `${fila.porcentajeAceptados ?? 0}%` }} />
                  </span>
                  <strong>{mostrar(fila.porcentajeAceptados)}</strong>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** SCRUM-677 · Dashboard de recepción y calidad (KPI-04 y KPI-05). */
export default function DashboardRecepcionCalidad() {
  const { usuario } = useSesion();
  const compras = useCompras();
  const hoy = fechaHoy();
  const [rango, setRango] = useState<Rango>('mes');
  const [periodo, setPeriodo] = useState<PeriodoRecepcion>(() => ({ desde: sumarDias(hoy, -29), hasta: hoy }));

  if (!usuario || !ROLES_CON_PERMISO.includes(usuario.rol)) {
    return (
      <section className="tarjeta dashboard-recepcion__sin-permiso" role="alert">
        <Lock size={28} aria-hidden="true" />
        <h2>Necesitas permiso de almacén</h2>
        <p className="texto-secundario">
          Este dashboard es para el responsable de almacén y control de mercadería. Ingresa con un usuario de
          Recepción, o pide acceso al administrador de compras.
        </p>
      </section>
    );
  }

  const elegirRango = (id: Exclude<Rango, 'personalizado'>, dias: number) => {
    setRango(id);
    setPeriodo({ desde: sumarDias(hoy, -dias), hasta: hoy });
  };
  const cambiarFecha = (campo: keyof PeriodoRecepcion, valor: string) => {
    setRango('personalizado');
    setPeriodo((actual) => ({ ...actual, [campo]: valor }));
  };

  const valido = periodoRecepcionValido(periodo, hoy);
  const datos = valido ? calcularIndicadoresRecepcion(compras, periodo) : null;
  const maximoTipo = datos ? Math.max(1, ...datos.porTipo.map((item) => item.lineas)) : 1;
  const conformidad = datos?.kpi04.valor ?? 0;

  const tarjetas = datos
    ? [
        {
          codigo: 'KPI-04',
          titulo: 'Recepciones conformes',
          icono: CheckCircle2,
          valor: datos.kpi04.valor,
          meta: METAS.kpi04.meta,
          semaforo: datos.kpi04.semaforo,
          nota: `${datos.kpi04.conformes} de ${datos.kpi04.total} líneas conciliadas`,
        },
        {
          codigo: 'KPI-05',
          titulo: 'Productos aceptados',
          icono: Award,
          valor: datos.kpi05.valor,
          meta: METAS.kpi05.meta,
          semaforo: datos.kpi05.semaforo,
          nota: `${datos.kpi05.aceptadas} de ${datos.kpi05.recibidas} unidades recibidas`,
        },
      ]
    : [];

  return (
    <div className="dashboard-recepcion">
      <section className="tarjeta dashboard-recepcion__filtros" aria-label="Periodo de consulta">
        <div className="dashboard-recepcion__rangos" role="group" aria-label="Periodo">
          {RANGOS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={rango === item.id ? undefined : 'btn-secundario'}
              aria-pressed={rango === item.id}
              onClick={() => elegirRango(item.id, item.dias)}
            >
              {item.etiqueta}
            </button>
          ))}
        </div>
        <div className="dashboard-recepcion__fechas">
          <label className="campo">
            Desde
            <input type="date" value={periodo.desde} max={hoy} onChange={(e) => cambiarFecha('desde', e.target.value)} />
          </label>
          <label className="campo">
            Hasta
            <input type="date" value={periodo.hasta} max={hoy} onChange={(e) => cambiarFecha('hasta', e.target.value)} />
          </label>
        </div>
        {!valido && (
          <p className="alerta alerta--error" role="alert">
            Selecciona fechas válidas: Desde debe ser anterior o igual a Hasta, y Hasta no puede superar hoy.
          </p>
        )}
        {compras.errorCarga && (
          <p className="alerta alerta--advertencia">Hay problemas de carga. Los datos pueden estar incompletos.</p>
        )}
      </section>

      {datos && datos.lineas.length === 0 && (
        <p className="estado-vacio">
          No hay recepciones validadas entre el {formatearFecha(periodo.desde)} y el {formatearFecha(periodo.hasta)}.
        </p>
      )}

      {datos && datos.lineas.length > 0 && (
        <>
          <div className="dashboard-recepcion__kpis" aria-label="Indicadores de recepción y calidad">
            {tarjetas.map((kpi, indice) => {
              const Icono = kpi.icono;
              return (
                <Aparecer key={kpi.codigo} orden={indice}>
                <article className={`tarjeta animacion-elevar dashboard-recepcion__kpi dashboard-recepcion__kpi--${kpi.semaforo}`}>
                  <header>
                    <span />
                    <Icono size={26} aria-hidden="true" className="dashboard-recepcion__icono" />
                  </header>
                  <h3>{kpi.titulo}</h3>
                  <p className="dashboard-recepcion__valor">
                    {kpi.valor === null ? '—' : <NumeroAnimado valor={kpi.valor} porcentaje />}
                  </p>
                  <p className="dashboard-recepcion__meta">
                    <span className="dashboard-recepcion__punto animacion-latido" aria-hidden="true" />
                    Meta: ≥ {kpi.meta}% · {TEXTO_SEMAFORO[kpi.semaforo]}
                  </p>
                  <progress max={100} value={kpi.valor ?? 0} aria-label={kpi.titulo} />
                  <p className="texto-secundario">{kpi.nota}</p>
                </article>
                </Aparecer>
              );
            })}
          </div>

          <div className="dashboard-recepcion__graficos">
            <Aparecer orden={2} className="tarjeta animacion-elevar dashboard-recepcion__panel">
              <h3>Estado de recepciones</h3>
              <div className="dashboard-recepcion__dona-contenedor">
                <DonaAnimada
                  valor={conformidad}
                  etiqueta="Conformes"
                  descripcion={`${mostrar(datos.kpi04.valor)} de líneas conformes`}
                />
                <ul className="dashboard-recepcion__leyenda">
                  <li>
                    <span className="dashboard-recepcion__muestra dashboard-recepcion__muestra--conforme" />
                    Conformes: {datos.kpi04.conformes}
                  </li>
                  <li>
                    <span className="dashboard-recepcion__muestra" />
                    Con discrepancias: {datos.kpi04.total - datos.kpi04.conformes}
                  </li>
                </ul>
              </div>
            </Aparecer>

            <Aparecer orden={3} className="tarjeta animacion-elevar dashboard-recepcion__panel">
              <h3>Discrepancias por tipo</h3>
              <ul className="dashboard-recepcion__barras">
                {datos.porTipo.map((item, indice) => (
                  <li key={item.tipo}>
                    <span>{item.tipo}</span>
                    <BarraAnimada porcentaje={(item.lineas / maximoTipo) * 100} retraso={300 + indice * 120} />
                    <strong>
                      <NumeroAnimado valor={item.lineas} />
                    </strong>
                  </li>
                ))}
              </ul>
              <p className="texto-secundario">Líneas afectadas. Una línea puede tener más de un tipo.</p>
            </Aparecer>
          </div>

          <div className="dashboard-recepcion__tablas animacion-aparecer" style={{ animationDelay: '360ms' }}>
            <TablaAgrupada titulo="Resultados por unidad de medida" columna="Unidad" filas={datos.porUnidad} />
            <TablaAgrupada titulo="Productos aceptados por proveedor" columna="Proveedor" filas={datos.porProveedor} />
          </div>

          <section className="tarjeta dashboard-recepcion__panel animacion-aparecer" style={{ animationDelay: '450ms' }}>
            <h3>Detalle de inspecciones</h3>
            <p className="texto-secundario">
              {datos.recepcionesValidadas === 1 ? '1 recepción validada' : `${datos.recepcionesValidadas} recepciones validadas`}{' '}
              entre el {formatearFecha(periodo.desde)} y el {formatearFecha(periodo.hasta)}.
            </p>
            <div className="tabla-contenedor">
              <table>
                <thead>
                  <tr>
                    <th>Recepción</th>
                    <th>Orden</th>
                    <th>Producto</th>
                    <th>Unidad</th>
                    <th>Recibidas</th>
                    <th>Aceptadas</th>
                    <th>Rechazadas</th>
                    <th>Inspección</th>
                    <th>Conciliación</th>
                  </tr>
                </thead>
                <tbody>
                  {datos.lineas.map((linea) => (
                    <tr key={`${linea.idRecepcion}-${linea.producto}`}>
                      <td>
                        <strong>{linea.documento}</strong>
                        <span className="dashboard-recepcion__sub">{formatearFecha(linea.fecha)}</span>
                      </td>
                      <td>
                        {linea.numeroOrden}
                        <span className="dashboard-recepcion__sub">{linea.proveedor}</span>
                      </td>
                      <td>{linea.producto}</td>
                      <td>{linea.unidad}</td>
                      <td>{linea.recibida}</td>
                      <td>{linea.aceptada}</td>
                      <td>
                        {linea.rechazada}
                        {linea.motivoRechazo && <span className="dashboard-recepcion__sub">{linea.motivoRechazo}</span>}
                      </td>
                      <td>{linea.resultadoInspeccion}</td>
                      <td>
                        {linea.conforme ? (
                          <span className="etiqueta etiqueta--exito">Conforme</span>
                        ) : (
                          <span className="dashboard-recepcion__tipos">
                            {linea.tipos.map((tipo) => (
                              <span key={tipo} className={CLASE_TIPO[tipo]}>
                                {tipo}
                              </span>
                            ))}
                          </span>
                        )}
                        {linea.observaciones.map((observacion) => (
                          <span key={observacion} className="dashboard-recepcion__sub">
                            {observacion}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {datos && datos.recepcionesPendientes.length > 0 && (
        <p className="alerta alerta--info">
          Pendientes de validación (no se cuentan en los indicadores):{' '}
          {datos.recepcionesPendientes
            .map((item) => `${item.documento} · ${item.numeroOrden} · ${formatearFecha(item.fecha)}`)
            .join('; ')}
          .
        </p>
      )}
    </div>
  );
}
