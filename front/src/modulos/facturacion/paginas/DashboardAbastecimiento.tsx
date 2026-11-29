import { useState } from 'react';
import { CalendarClock, CheckCircle2, Users, ChevronRight } from 'lucide-react';
import { useCompras } from '../../../estado/useCompras';
import { fechaHoy, formatearFecha } from '../../../utilidades/fechas';
import { calcularIndicadoresAbastecimiento, periodoValido, type Periodo } from '../servicios/indicadoresAbastecimiento';
import './DashboardAbastecimiento.css';

type Indicador = 'entregas' | 'competencia' | 'vencidos';

const formato = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });
const mostrarPorcentaje = (valor: number | null) => valor === null ? '—' : `${formato.format(valor)} %`;

export default function DashboardAbastecimiento() {
  const compras = useCompras();
  const hoy = fechaHoy();
  const [periodo, setPeriodo] = useState<Periodo>(() => ({ desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }));
  const [activo, setActivo] = useState<Indicador>('entregas');
  const valido = periodoValido(periodo, hoy);
  const datos = valido ? calcularIndicadoresAbastecimiento(compras, periodo, hoy) : null;

  const tarjetas = datos ? [
    { id: 'entregas' as const, codigo: 'KPI-01', titulo: 'Entregas completas', icono: CheckCircle2, valor: mostrarPorcentaje(datos.entregas.valor), nota: `${datos.entregas.completas} de ${datos.entregas.total} órdenes`, progreso: datos.entregas.valor },
    { id: 'competencia' as const, codigo: 'KPI-02', titulo: 'Competencia de cotizaciones', icono: Users, valor: mostrarPorcentaje(datos.competencia.valor), nota: `${datos.competencia.conCompetencia} de ${datos.competencia.total} solicitudes cerradas`, progreso: datos.competencia.valor },
    { id: 'vencidos' as const, codigo: 'KPI-03', titulo: 'Compromisos vencidos', icono: CalendarClock, valor: datos.vencidos.valor === null ? '—' : formato.format(datos.vencidos.valor), nota: `${datos.vencidos.totalCompromisos} compromisos disponibles del periodo`, progreso: null },
  ] : [];

  return (
    <div className="dashboard-abastecimiento">
      <section className="tarjeta dashboard-abastecimiento__filtros" aria-label="Periodo de consulta">
        <div className="dashboard-abastecimiento__periodo">
          <label className="campo">Desde
            <input type="date" value={periodo.desde} max={hoy} onChange={e => setPeriodo(p => ({ ...p, desde: e.target.value }))} />
          </label>
          <label className="campo">Hasta
            <input type="date" value={periodo.hasta} max={hoy} onChange={e => setPeriodo(p => ({ ...p, hasta: e.target.value }))} />
          </label>
          <button type="button" className="btn-secundario" onClick={() => setPeriodo({ desde: `${hoy.slice(0, 7)}-01`, hasta: hoy })}>Este mes</button>
          <button type="button" className="btn-secundario" onClick={() => setPeriodo({ desde: `${hoy.slice(0, 4)}-01-01`, hasta: hoy })}>Este año</button>
        </div>
        <p className="texto-secundario">Datos disponibles en el navegador al {formatearFecha(hoy)}. El periodo filtra las fechas de origen; no reconstruye estados históricos.</p>
        {!valido && <p className="alerta alerta--error" role="alert">Selecciona fechas válidas: Desde debe ser anterior o igual a Hasta, y Hasta no puede superar hoy.</p>}
        {compras.errorCarga && <p className="alerta alerta--advertencia">Hay problemas de carga. Los datos disponibles pueden estar incompletos.</p>}
      </section>

      {datos && <>
        <div className="dashboard-abastecimiento__indicadores" aria-label="Indicadores de compras">
          {tarjetas.map(kpi => {
            const Icono = kpi.icono;
            return (
              <button type="button" className="tarjeta dashboard-abastecimiento__kpi" key={kpi.id}
                aria-pressed={activo === kpi.id} aria-controls="detalle-indicador" onClick={() => setActivo(kpi.id)}>
                <span className="dashboard-abastecimiento__cabecera"><span className="dashboard-abastecimiento__icono"><Icono size={22} aria-hidden="true" /></span><span className="texto-secundario">{kpi.codigo}</span></span>
                <strong>{kpi.titulo}</strong>
                <span className="dashboard-abastecimiento__valor">{kpi.valor}</span>
                <span className="texto-secundario">{kpi.valor === '—' ? 'Sin datos suficientes' : kpi.nota}</span>
                {kpi.progreso !== null && <progress max={100} value={kpi.progreso} aria-label={kpi.titulo} />}
                <span className="dashboard-abastecimiento__enlace">{activo === kpi.id ? 'Detalle seleccionado' : 'Ver detalle'} <ChevronRight size={16} aria-hidden="true" /></span>
              </button>
            );
          })}
        </div>
        <section className="tarjeta dashboard-abastecimiento__detalle" id="detalle-indicador" aria-label="Detalle del indicador">
          {activo === 'entregas' && <>
            <h2>Entregas completas</h2>
            <p className="texto-secundario">Órdenes confirmadas o cerradas, emitidas en el periodo, cuyas líneas están totalmente cubiertas por cantidades aceptadas en recepciones validadas.</p>
            {datos.entregas.filas.length === 0 ? <p className="estado-vacio">No hay órdenes elegibles en el periodo.</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Orden</th><th>Proveedor</th><th>Emisión</th><th>Líneas completas</th><th>Estado de entrega</th></tr></thead>
                <tbody>{datos.entregas.filas.map(fila => <tr key={fila.idOrden}>
                  <td><details><summary>{fila.numero}</summary><ul className="dashboard-abastecimiento__lineas">{fila.saldos.map(linea => <li key={linea.idDetalle}>{linea.producto}: {linea.aceptadas}/{linea.ordenadas} aceptadas · {linea.pendientes} pendientes</li>)}</ul></details></td>
                  <td>{fila.proveedor}</td><td>{formatearFecha(fila.fecha)}</td><td>{fila.completas}/{fila.totalLineas}</td>
                  <td><span className={fila.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--info'}>{fila.conforme ? 'Completa' : 'Pendiente'}</span></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
          {activo === 'competencia' && <>
            <h2>Competencia de cotizaciones</h2>
            <p className="texto-secundario">Porcentaje de solicitudes cerradas, creadas en el periodo, con ofertas registradas de al menos dos proveedores distintos. No se cuentan dos veces las ofertas de un mismo proveedor.</p>
            {datos.competencia.filas.length === 0 ? <p className="estado-vacio">No hay solicitudes cerradas en el periodo.</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Solicitud</th><th>Fecha</th><th>Proveedores que cotizaron</th><th>Cantidad</th><th>Competencia</th></tr></thead>
                <tbody>{datos.competencia.filas.map(fila => <tr key={fila.idSolicitud}>
                  <td>#{fila.idSolicitud}</td><td>{formatearFecha(fila.fecha)}</td><td>{fila.proveedores.join(', ') || 'Sin ofertas'}</td><td>{fila.cantidad}</td>
                  <td><span className={fila.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--info'}>{fila.conforme ? 'Con competencia' : 'Sin competencia'}</span></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
          {activo === 'vencidos' && <>
            <h2>Compromisos vencidos</h2>
            <p className="texto-secundario">Compromisos de órdenes confirmadas cuya fecha de entrega pertenece al periodo, es anterior a hoy y todavía tienen cantidades pendientes. Solo se consideran compromisos disponibles en el almacén local.</p>
            {datos.vencidos.filas.length === 0 ? <p className="estado-vacio">{datos.vencidos.totalCompromisos === 0 ? 'No hay compromisos elegibles disponibles en el periodo.' : 'No hay compromisos vencidos con saldo pendiente en los datos disponibles.'}</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Orden</th><th>Compromiso</th><th>Proveedor</th><th>Producto</th><th>Fecha comprometida</th><th>Pendiente</th></tr></thead>
                <tbody>{datos.vencidos.filas.map(fila => <tr key={`${fila.idOrden}-${fila.idDetalle}-${fila.idCompromiso}`}>
                  <td>{fila.numeroOrden}</td><td>#{fila.idCompromiso}</td><td>{fila.proveedor}</td><td>{fila.producto}</td><td>{formatearFecha(fila.fechaEntrega)}</td><td><strong>{fila.cantidadPendiente}</strong></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
        </section>
      </>}
    </div>
  );
}
