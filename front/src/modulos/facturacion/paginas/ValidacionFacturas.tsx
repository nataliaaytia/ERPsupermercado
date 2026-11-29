import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCompras } from '../../../estado/useCompras';
import { notificarMensaje } from '../../../estado/almacenCompras';
import { formatearFecha } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { enviarAPagos, esFacturaEditable, precioNetoFacturado, rechazarFactura, validarFactura } from '../servicios/facturas';
import { conciliarConRecepciones } from '../servicios/conciliacionRecepciones';
import ConciliacionRecepciones from '../componentes/ConciliacionRecepciones';
import { analizarDiferenciasPrecio } from '../servicios/diferenciasPrecio';
import DiferenciasPrecio from '../componentes/DiferenciasPrecio';
import DetalleFactura from '../componentes/DetalleFactura';
import { validarImportesFactura } from '../servicios/importesFactura';
import { buscarFacturas, FILTROS_INICIALES, paginarFacturas, type FiltrosFacturas } from '../servicios/busquedaFacturas';
import './RegistrarFactura.css';
import '../facturacion.css';
import type { EstadoFactura, Factura } from '../tipos';

const CLASE_ESTADO: Record<EstadoFactura, string> = {
  Borrador: 'etiqueta etiqueta--info',
  'Devuelta para corrección': 'etiqueta etiqueta--error',
  Registrada: 'etiqueta etiqueta--info',
  Validada: 'etiqueta etiqueta--exito',
  'Con inconsistencias': 'etiqueta etiqueta--error',
  'Enviada a pagos': 'etiqueta etiqueta--exito',
  Rechazada: 'etiqueta',
};

function ejecutar(accion: () => void) {
  try {
    accion();
  } catch (fallo) {
    notificarMensaje(fallo instanceof Error ? fallo.message : 'No se pudo completar la acción.', 'error');
  }
}

function DetalleMatching({ factura }: { factura: Factura }) {
  const resultado = factura.resultadoMatching;
  if (!resultado) return <p className="texto-secundario">Todavía no se ejecutó la validación de tres vías.</p>;
  return (
    <>
      <div className="tabla-contenedor">
        <table>
          <thead>
            <tr>
              <th>Producto</th>
              <th>Orden (cant.)</th>
              <th>Recepción (aceptadas)</th>
              <th>Factura (cant.)</th>
              <th>Precio orden</th>
              <th>Precio factura</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {resultado.lineas.map((linea) => (
              <tr key={linea.idDetalleOrden}>
                <td>{linea.descripcion}</td>
                <td>{linea.cantidadOrdenada}</td>
                <td>{linea.cantidadAceptada}</td>
                <td>{linea.cantidadFacturada}</td>
                <td>{moneda(linea.precioOrden)}</td>
                <td>{moneda(linea.precioFacturado)}</td>
                <td>
                  <span className={linea.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--error'}>
                    {linea.conforme ? 'Conforme' : 'Diferencia'}
                  </span>
                  {!linea.conforme && <p className="texto-secundario">{linea.observacion}</p>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {resultado.observaciones.map((observacion) => (
        <p key={observacion} className="alerta alerta--advertencia">{observacion}</p>
      ))}
    </>
  );
}

/** SCRUM-673: conciliación de una factura con las recepciones parciales de su orden. */
function ConciliacionFactura({ compras, factura }: { compras: ReturnType<typeof useCompras>; factura: Factura }) {
  const resultado = conciliarConRecepciones(
    compras,
    factura.idOrden,
    new Map(factura.detalles.map((detalle) => [detalle.idDetalleOrden, detalle.cantidad])),
    factura.idFactura,
  );
  return resultado ? <ConciliacionRecepciones resultado={resultado} /> : null;
}

/** SCRUM-674: diferencias de precio de una factura registrada frente a su orden. */
function DiferenciasPrecioFactura({ compras, factura }: { compras: ReturnType<typeof useCompras>; factura: Factura }) {
  const resultado = analizarDiferenciasPrecio(compras, factura.idOrden, factura.detalles.map((detalle) => ({ ...detalle, precioUnitario: precioNetoFacturado(detalle) })));
  return resultado ? <DiferenciasPrecio resultado={resultado} /> : null;
}

/** Validación de facturas con 3-way matching y envío a Gestión de Pagos. */
export default function ValidacionFacturas() {
  const compras = useCompras();
  const navegar = useNavigate();
  const { facturas, ordenes } = compras;
  const [idAbierta, setIdAbierta] = useState<number | null>(null);

  const [filtros, setFiltros] = useState<FiltrosFacturas>(FILTROS_INICIALES);
  const [paginaSolicitada, setPaginaSolicitada] = useState(1);
  const resultados = paginarFacturas(buscarFacturas(facturas, filtros), paginaSolicitada);
  const estados = Object.keys(CLASE_ESTADO) as EstadoFactura[];

  function cambiarFiltros(nuevos: FiltrosFacturas) {
    setFiltros(nuevos);
    setPaginaSolicitada(1);
    setIdAbierta(null);
  }

  function cambiarPagina(pagina: number) {
    setPaginaSolicitada(pagina);
    setIdAbierta(null);
  }

  if (facturas.length === 0) {
    return <p className="estado-vacio">Todavía no hay facturas registradas.</p>;
  }
  return (
    <div className="lista-facturas">
      <p className="texto-secundario">Almacenamiento local: las facturas se conservan en este navegador.</p>
      <section className="tarjeta facturas-busqueda" aria-label="Buscar facturas">
        <h2>Buscar facturas</h2>
        <div className="facturas-busqueda__filtros">
          <label className="campo">
            <span>Proveedor</span>
            <input type="search" value={filtros.proveedor} placeholder="Razón social o NIT"
              onChange={(evento) => cambiarFiltros({ ...filtros, proveedor: evento.target.value })} />
          </label>
          <label className="campo">
            <span>Número de factura</span>
            <input type="search" value={filtros.numero} placeholder="Ej. 50"
              onChange={(evento) => cambiarFiltros({ ...filtros, numero: evento.target.value })} />
          </label>
          <label className="campo">
            <span>Estado</span>
            <select value={filtros.estado}
              onChange={(evento) => cambiarFiltros({ ...filtros, estado: evento.target.value as FiltrosFacturas['estado'] })}>
              <option value="">Todos los estados</option>
              {estados.map((estado) => <option key={estado} value={estado}>{estado}</option>)}
            </select>
          </label>
          <button type="button" className="btn-secundario" onClick={() => cambiarFiltros(FILTROS_INICIALES)}>
            Limpiar filtros
          </button>
        </div>
        <p className="texto-secundario facturas-busqueda__resultados" role="status">
          {resultados.total === 0 ? '0 facturas encontradas' : `${resultados.desde}–${resultados.hasta} de ${resultados.total} facturas`}
        </p>
      </section>
      {resultados.total === 0 && <p className="estado-vacio">No hay facturas que coincidan con los filtros.</p>}
      {resultados.elementos.map((factura) => {
        const importes = validarImportesFactura(factura.detalles, factura.totalDeclarado, factura);
        const abierta = idAbierta === factura.idFactura;
        const orden = ordenes.find((item) => item.idOrden === factura.idOrden);
        return (
          <article key={factura.idFactura} className="tarjeta">
            <header className="resumen">
              <div>
                <h2>Factura {factura.numeroFactura}</h2>
                <p className="texto-secundario">
                  {factura.razonSocialProveedor} · NIT {factura.nitProveedor} · {orden?.numero ?? `Orden #${factura.idOrden}`}
                </p>
              </div>
              <span className={CLASE_ESTADO[factura.estado]}>{factura.estado}</span>
            </header>
            <dl className="cantidades">
              <div><dt>Emisión</dt><dd>{formatearFecha(factura.fechaEmision)}</dd></div>
              <div><dt>Total facturado</dt><dd>{moneda(factura.total)}</dd></div>
              {factura.totalDeclarado !== undefined && <div><dt>Total declarado</dt><dd>{moneda(factura.totalDeclarado)}</dd></div>}
              <div><dt>Versión</dt><dd>{factura.version ?? 1}</dd></div>
              <div><dt>Vencimiento</dt><dd>{factura.fechaVencimiento ? formatearFecha(factura.fechaVencimiento) : '—'}</dd></div>
            </dl>
            {factura.estado === 'Borrador' && (
              <p className="texto-secundario">Borrador guardado. Todavía no se ha remitido a matching.</p>
            )}
            {esFacturaEditable(factura) && (
              <section className={`factura-registro__validacion ${importes.conforme ? 'factura-registro__validacion--ok' : 'factura-registro__validacion--error'}`} aria-label="Validación de importes internos">
                <strong>{importes.conforme ? 'Importes conformes' : 'Importes pendientes de corrección'}</strong>
                <span>Total recalculado: {moneda(importes.total)} · Impuestos adicionales: {moneda(importes.impuestos)}</span>
                {importes.diferencia !== null && <span>Diferencia declarada − calculada: {moneda(importes.diferencia)}</span>}
                {!importes.conforme && <ul>{importes.errores.map((mensaje, i) => <li key={i}>{mensaje}</li>)}</ul>}
                <small>{importes.conforme ? 'Validación aritmética correcta; matching pendiente.' : 'No está lista para remitir a matching.'}</small>
              </section>
            )}
            <DetalleFactura factura={factura} numeroOrden={orden?.numero} importes={importes} />
            <div className="acciones">
              {esFacturaEditable(factura) && (
                <button type="button" className="btn-secundario" onClick={() => navegar(`/facturacion/registrar?editar=${factura.idFactura}`)}>
                  Corregir factura
                </button>
              )}
              {(factura.estado === 'Registrada' || factura.estado === 'Con inconsistencias') && (
                <button type="button" onClick={() => ejecutar(() => validarFactura(factura.idFactura))}>
                  Validar (3 vías)
                </button>
              )}
              {factura.estado === 'Validada' && (
                <button type="button" onClick={() => ejecutar(() => enviarAPagos(factura.idFactura))}>Enviar a pagos</button>
              )}
              {factura.estado === 'Con inconsistencias' && (
                <button type="button" className="btn-peligro" onClick={() => ejecutar(() => rechazarFactura(factura.idFactura))}>
                  Rechazar factura
                </button>
              )}
              <button type="button" className="btn-secundario" onClick={() => setIdAbierta(abierta ? null : factura.idFactura)} aria-expanded={abierta}>
                {abierta ? 'Ocultar comparación' : 'Ver comparación'}
              </button>
            </div>
            {abierta && <DetalleMatching factura={factura} />}
            {abierta && <ConciliacionFactura compras={compras} factura={factura} />}
            {abierta && <DiferenciasPrecioFactura compras={compras} factura={factura} />}
          </article>
        );
      })}
      {resultados.total > 0 && (
        <nav className="facturas-busqueda__paginacion" aria-label="Paginación de facturas">
          <button type="button" className="btn-secundario" disabled={resultados.pagina === 1}
            onClick={() => cambiarPagina(resultados.pagina - 1)}>Anterior</button>
          <span className="texto-secundario">Página {resultados.pagina} de {resultados.paginas}</span>
          <button type="button" className="btn-secundario" disabled={resultados.pagina === resultados.paginas}
            onClick={() => cambiarPagina(resultados.pagina + 1)}>Siguiente</button>
        </nav>
      )}
    </div>
  );
}
