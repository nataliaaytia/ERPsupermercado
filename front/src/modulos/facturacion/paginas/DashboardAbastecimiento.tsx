import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Users, ChevronRight } from 'lucide-react';
import { useCompras } from '../../../estado/useCompras';
import { fechaHoy, formatearFecha } from '../../../utilidades/fechas';
import { periodoValido, type Periodo } from '../servicios/indicadoresAbastecimiento';
import { consultarIndicadoresAbastecimiento, type IndicadoresAbastecimiento } from '../servicios/dashboardAbastecimientoApi';
import { NumeroAnimado } from '../componentes/animaciones';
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

  // SCRUM-667: los indicadores los calcula el servidor de Facturación.
  const hayDatosBase = compras.ordenes.length > 0;
  const clave = `${periodo.desde}|${periodo.hasta}|${hayDatosBase}`;
  const [consulta, setConsulta] = useState<{ clave: string; datos: IndicadoresAbastecimiento | null; error: string }>({
    clave: '',
    datos: null,
    error: '',
  });
  useEffect(() => {
    if (!valido) return;
    let vigente = true;
    consultarIndicadoresAbastecimiento(compras, periodo)
      .then((resultado) => vigente && setConsulta({ clave, datos: resultado, error: '' }))
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setConsulta({ clave, datos: null, error: fallo instanceof Error ? fallo.message : 'No se pudieron consultar los indicadores.' });
      });
    return () => {
      vigente = false;
    };
    // Los nombres de órdenes y proveedores llegan del almacén: se recalcula cuando cargan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valido, clave]);
  const cargando = valido && consulta.clave !== clave;
  const datos = valido && !cargando ? consulta.datos : null;
  const errorConsulta = valido && !cargando ? consulta.error : '';

  const tarjetas = datos ? [
    { id: 'entregas' as const, codigo: 'KPI-01', titulo: 'Entregas completas', icono: CheckCircle2, valor: mostrarPorcentaje(datos.entregas?.valor ?? null), numero: datos.entregas?.valor ?? null, porcentaje: true, nota: datos.entregas ? `${datos.entregas.completas} de ${datos.entregas.total} compromisos` : '', progreso: datos.entregas?.valor ?? null },
    { id: 'competencia' as const, codigo: 'KPI-02', titulo: 'Competencia de cotizaciones', icono: Users, valor: mostrarPorcentaje(datos.competencia?.valor ?? null), numero: datos.competencia?.valor ?? null, porcentaje: true, nota: datos.competencia ? `${datos.competencia.conCompetencia} de ${datos.competencia.total} solicitudes cerradas` : '', progreso: datos.competencia?.valor ?? null },
    { id: 'vencidos' as const, codigo: 'KPI-03', titulo: 'Compromisos vencidos', icono: CalendarClock, valor: datos.vencidos?.valor == null ? '—' : formato.format(datos.vencidos.valor), numero: datos.vencidos?.valor ?? null, porcentaje: false, nota: 'con saldo pendiente a la fecha final', progreso: null },
  ] : [];

  // Cumplimiento por proveedor (como en el mockup): aceptado sobre comprometido.
  const porProveedor = Object.values(
    (datos?.entregas?.filas ?? []).reduce<Record<string, { proveedor: string; aceptada: number; comprometida: number }>>((grupos, fila) => {
      const grupo = (grupos[fila.proveedor] ??= { proveedor: fila.proveedor, aceptada: 0, comprometida: 0 });
      grupo.aceptada += Math.min(fila.aceptada, fila.comprometida);
      grupo.comprometida += fila.comprometida;
      return grupos;
    }, {}),
  ).map((grupo) => ({ ...grupo, porcentaje: grupo.comprometida ? Math.round((grupo.aceptada / grupo.comprometida) * 1000) / 10 : 0 }));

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
        <p className="texto-secundario">
          {cargando ? 'Consultando indicadores…' : datos ? `Actualizado el ${formatearFecha(datos.actualizadoEn.slice(0, 10))}.` : ''}
        </p>
        {errorConsulta && <p className="alerta alerta--error" role="alert">{errorConsulta}</p>}
        {datos?.avisos.map((aviso) => <p key={aviso} className="alerta alerta--advertencia">{aviso}</p>)}
        {!valido && <p className="alerta alerta--error" role="alert">Selecciona fechas válidas: Desde debe ser anterior o igual a Hasta, y Hasta no puede superar hoy.</p>}
        {compras.errorCarga && <p className="alerta alerta--advertencia">Hay problemas de carga. Los datos disponibles pueden estar incompletos.</p>}
      </section>

      {datos && <>
        <div className="dashboard-abastecimiento__indicadores" aria-label="Indicadores de compras">
          {tarjetas.map((kpi, indice) => {
            const Icono = kpi.icono;
            return (
              <button type="button" className="tarjeta dashboard-abastecimiento__kpi animacion-aparecer animacion-elevar" key={kpi.id}
                style={{ animationDelay: `${indice * 90}ms` }}
                aria-pressed={activo === kpi.id} aria-controls="detalle-indicador" onClick={() => setActivo(kpi.id)}>
                <span className="dashboard-abastecimiento__cabecera"><span className="dashboard-abastecimiento__icono"><Icono size={22} aria-hidden="true" /></span></span>
                <strong>{kpi.titulo}</strong>
                <span className="dashboard-abastecimiento__valor">
                  {kpi.numero === null ? '—' : <NumeroAnimado valor={kpi.numero} porcentaje={kpi.porcentaje} />}
                </span>
                <span className="texto-secundario">{kpi.valor === '—' ? 'Sin datos suficientes' : kpi.nota}</span>
                {kpi.progreso !== null && <progress max={100} value={kpi.progreso} aria-label={kpi.titulo} />}
                <span className="dashboard-abastecimiento__enlace">{activo === kpi.id ? 'Detalle seleccionado' : 'Ver detalle'} <ChevronRight size={16} aria-hidden="true" /></span>
              </button>
            );
          })}
        </div>
        {porProveedor.length > 0 && (
          <section className="tarjeta dashboard-abastecimiento__proveedores animacion-aparecer" style={{ animationDelay: '270ms' }} aria-labelledby="cumplimiento-proveedor">
            <h2 id="cumplimiento-proveedor">Cumplimiento por proveedor</h2>
            <div className="dashboard-abastecimiento__columnas" role="list">
              {porProveedor.map((grupo, indice) => (
                <div key={grupo.proveedor} className="dashboard-abastecimiento__columna" role="listitem"
                  aria-label={`${grupo.proveedor}: ${formato.format(grupo.porcentaje)} %`}>
                  <span className="dashboard-abastecimiento__columna-valor"><NumeroAnimado valor={grupo.porcentaje} porcentaje /></span>
                  <span className="dashboard-abastecimiento__columna-pista">
                    <span style={{ height: `${grupo.porcentaje}%`, animationDelay: `${350 + indice * 120}ms` }} />
                  </span>
                  <span className="dashboard-abastecimiento__columna-nombre">{grupo.proveedor}</span>
                </div>
              ))}
            </div>
          </section>
        )}
        <section className="tarjeta dashboard-abastecimiento__detalle animacion-aparecer" style={{ animationDelay: '360ms' }} id="detalle-indicador" aria-label="Detalle del indicador">
          {activo === 'entregas' && <>
            <h2>Entregas completas</h2>
            <p className="texto-secundario">Compromisos de entrega pactados en el periodo y cuánto se aceptó de cada uno en las recepciones.</p>
            {!datos.entregas || datos.entregas.filas.length === 0 ? <p className="estado-vacio">No hay compromisos de entrega en el periodo.</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Orden</th><th>Proveedor</th><th>Producto</th><th>Fecha pactada</th><th>Aceptado</th><th>Estado de entrega</th></tr></thead>
                <tbody>{datos.entregas.filas.map(fila => <tr key={fila.idCompromiso}>
                  <td>{fila.numeroOrden}</td><td>{fila.proveedor}</td><td>{fila.producto}</td><td>{formatearFecha(fila.fechaPactada)}</td>
                  <td>{fila.aceptada}/{fila.comprometida}</td>
                  <td><span className={fila.saldo === 0 ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--info'}>{fila.saldo === 0 ? 'Completa' : `Faltan ${fila.saldo}`}</span></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
          {activo === 'competencia' && <>
            <h2>Competencia de cotizaciones</h2>
            <p className="texto-secundario">Porcentaje de solicitudes cerradas, creadas en el periodo, con ofertas registradas de al menos dos proveedores distintos. No se cuentan dos veces las ofertas de un mismo proveedor.</p>
            {!datos.competencia || datos.competencia.filas.length === 0 ? <p className="estado-vacio">No hay solicitudes cerradas en el periodo.</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Solicitud</th><th>Cierre</th><th>Proveedores que cotizaron</th><th>Cantidad</th><th>Competencia</th></tr></thead>
                <tbody>{datos.competencia.filas.map(fila => <tr key={fila.idSolicitud}>
                  <td>#{fila.idSolicitud}</td><td>{formatearFecha(fila.fechaCierre)}</td><td>{fila.proveedores.join(', ') || 'Sin ofertas'}</td><td>{fila.cantidad}</td>
                  <td><span className={fila.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--info'}>{fila.conforme ? 'Con competencia' : 'Sin competencia'}</span></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
          {activo === 'vencidos' && <>
            <h2>Compromisos vencidos</h2>
            <p className="texto-secundario">Compromisos cuya fecha de entrega pertenece al periodo, ya pasó y todavía tienen cantidades pendientes.</p>
            {!datos.vencidos || datos.vencidos.filas.length === 0 ? <p className="estado-vacio">No hay compromisos vencidos con saldo pendiente en el periodo.</p> :
              <div className="tabla-contenedor"><table>
                <thead><tr><th>Orden</th><th>Compromiso</th><th>Proveedor</th><th>Producto</th><th>Fecha comprometida</th><th>Pendiente</th></tr></thead>
                <tbody>{datos.vencidos.filas.map(fila => <tr key={fila.idCompromiso}>
                  <td>{fila.numeroOrden}</td><td>#{fila.idCompromiso}</td><td>{fila.proveedor}</td><td>{fila.producto}</td><td>{formatearFecha(fila.fechaPactada)}</td><td><strong>{fila.saldo}</strong></td>
                </tr>)}</tbody>
              </table></div>}
          </>}
        </section>
      </>}
    </div>
  );
}
