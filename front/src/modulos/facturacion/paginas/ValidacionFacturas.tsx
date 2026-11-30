import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCompras } from '../../../estado/useCompras';
import { notificarMensaje } from '../../../estado/almacenCompras';
import {
  formatearFecha,
  formatearFechaHora,
} from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';

import {
  enviarAPagos,
  esFacturaEditable,
  precioNetoFacturado,
  rechazarFactura,
  remitirFactura,
} from '../servicios/facturas';

import { conciliarConRecepciones } from '../servicios/conciliacionRecepciones';
import ConciliacionRecepciones from '../componentes/ConciliacionRecepciones';

import { analizarDiferenciasPrecio } from '../servicios/diferenciasPrecio';
import DiferenciasPrecio from '../componentes/DiferenciasPrecio';

import { analizarDiferenciasProducto } from '../servicios/diferenciasProductoCantidad';
import DiferenciasProductoCantidad from '../componentes/DiferenciasProductoCantidad';

import DetalleFactura from '../componentes/DetalleFactura';
import HistorialMatching from '../componentes/HistorialMatching';
import { estadoReevaluacion, historialDe } from '../servicios/historialMatching';
import { useSesion } from '../../../contexto/SesionContext';
import { esDevolvible, puedeDevolver, versionDevuelta } from '../servicios/devolucionFactura';
import { FormularioDevolucion, HistorialDevoluciones, ObservacionDevolucion } from '../componentes/DevolucionFactura';
import { aprobacionVigente, estadoAprobacion, puedeAprobar } from '../servicios/aprobacionFactura';
import { ConfirmacionAprobacion, ConstanciaAprobacion } from '../componentes/AprobacionFactura';
import { ejecutarMatching, esRemitida } from '../servicios/matchingTresVias';
import { validarImportesFactura } from '../servicios/importesFactura';

import {
  buscarFacturas,
  FILTROS_INICIALES,
  paginarFacturas,
  type FiltrosFacturas,
} from '../servicios/busquedaFacturas';

import type { EstadoFactura, Factura } from '../tipos';

import './RegistrarFactura.css';
import '../facturacion.css';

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
    notificarMensaje(
      fallo instanceof Error
        ? fallo.message
        : 'No se pudo completar la acción.',
      'error',
    );
  }
}

function DetalleMatching({ factura }: { factura: Factura }) {
  const resultado = factura.resultadoMatching;

  if (!resultado) {
    return (
      <p className="texto-secundario">
        Todavía no se ejecutó el matching de esta versión.
      </p>
    );
  }

  // SCRUM-682: resultado por versión con referencias de cada línea.
  const conReferencias = resultado.lineas.some((linea) => linea.referencias?.length);

  return (
    <>
      <p>
        <span className={resultado.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--error'}>
          {resultado.conforme ? 'Matching conforme' : 'Matching observado'}
        </span>
        {resultado.version !== undefined && (
          <span className="texto-secundario"> · Versión {resultado.version}</span>
        )}
      </p>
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
              {conReferencias && <th>Referencias</th>}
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
                  <span
                    className={
                      linea.conforme
                        ? 'etiqueta etiqueta--exito'
                        : 'etiqueta etiqueta--error'
                    }
                  >
                    {linea.conforme ? 'Conforme' : 'Diferencia'}
                  </span>

                  {!linea.conforme && (
                    <p className="texto-secundario">
                      {linea.observacion}
                    </p>
                  )}
                </td>
                {conReferencias && (
                  <td>
                    <ul className="texto-secundario lista-referencias-matching">
                      {(linea.referencias ?? []).map((referencia) => (
                        <li key={referencia}>{referencia}</li>
                      ))}
                    </ul>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {resultado.observaciones.map((observacion) => (
        <p
          key={observacion}
          className="alerta alerta--advertencia"
        >
          {observacion}
        </p>
      ))}
    </>
  );
}

/** SCRUM-673: conciliación con recepciones parciales. */
function ConciliacionFactura({
  compras,
  factura,
}: {
  compras: ReturnType<typeof useCompras>;
  factura: Factura;
}) {
  const resultado = conciliarConRecepciones(
    compras,
    factura.idOrden,
    new Map(
      factura.detalles.map((detalle) => [
        detalle.idDetalleOrden,
        detalle.cantidad,
      ]),
    ),
    factura.idFactura,
  );

  return resultado
    ? <ConciliacionRecepciones resultado={resultado} />
    : null;
}

/** SCRUM-674: comparación de precios frente a la orden. */
function DiferenciasPrecioFactura({
  compras,
  factura,
}: {
  compras: ReturnType<typeof useCompras>;
  factura: Factura;
}) {
  const resultado = analizarDiferenciasPrecio(
    compras,
    factura.idOrden,
    factura.detalles.map((detalle) => ({
      ...detalle,
      precioUnitario: precioNetoFacturado(detalle),
    })),
  );

  return resultado
    ? <DiferenciasPrecio resultado={resultado} />
    : null;
}

/** SCRUM-675: productos ajenos, cantidades no aceptadas y excedentes. */
function DiferenciasProductoFactura({
  compras,
  factura,
}: {
  compras: ReturnType<typeof useCompras>;
  factura: Factura;
}) {
  const resultado = analizarDiferenciasProducto(
    compras,
    factura.idOrden,
    factura.detalles,
    factura.idFactura,
  );

  return resultado
    ? <DiferenciasProductoCantidad resultado={resultado} />
    : null;
}

/** Consulta, remisión, validación y seguimiento de facturas. */
export default function ValidacionFacturas() {
  const compras = useCompras();
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const { usuario } = useSesion();
  // SCRUM-680: factura con el formulario de devolución abierto.
  const [idDevolucion, setIdDevolucion] = useState<number | null>(null);
  // SCRUM-681: factura con la confirmación de aprobación abierta.
  const [idAprobacion, setIdAprobacion] = useState<number | null>(null);
  // SCRUM-682: factura cuyo matching se está ejecutando (evita ejecutarlo dos veces).
  const [idEjecutando, setIdEjecutando] = useState<number | null>(null);

  async function correrMatching(idFactura: number) {
    setIdEjecutando(idFactura);
    try {
      await ejecutarMatching(idFactura);
    } catch (fallo) {
      notificarMensaje(fallo instanceof Error ? fallo.message : 'No se pudo ejecutar el matching.', 'error');
    } finally {
      setIdEjecutando(null);
    }
  }

  const { facturas, ordenes } = compras;

  const [idAbierta, setIdAbierta] =
    useState<number | null>(null);

  const [remisionPendiente, setRemisionPendiente] =
    useState<{
      id: number;
      version: number;
    } | null>(null);

  const [filtros, setFiltros] =
    useState<FiltrosFacturas>(FILTROS_INICIALES);

  const [paginaSolicitada, setPaginaSolicitada] =
    useState(1);

  const facturaSolicitada = Number(parametros.get('factura'));
  const facturaDesdeRuta =
    Number.isSafeInteger(facturaSolicitada) && facturaSolicitada > 0
      ? compras.facturas.find(
          (item) => item.idFactura === facturaSolicitada,
        )
      : undefined;
  const filtrosAplicados = facturaDesdeRuta
    ? { ...filtros, numero: facturaDesdeRuta.numeroFactura }
    : filtros;
  const idAbiertaActual = facturaDesdeRuta?.idFactura ?? idAbierta;

  const resultados = paginarFacturas(
    buscarFacturas(facturas, filtrosAplicados),
    paginaSolicitada,
  );

  const estados = Object.keys(CLASE_ESTADO) as EstadoFactura[];

  function cambiarFiltros(nuevos: FiltrosFacturas) {
    setRemisionPendiente(null);
    setFiltros(nuevos);
    setPaginaSolicitada(1);
    setIdAbierta(null);
    setParametros(
      (actuales) => {
        actuales.delete('factura');
        return actuales;
      },
      { replace: true },
    );
  }

  function cambiarPagina(pagina: number) {
    setRemisionPendiente(null);
    setPaginaSolicitada(pagina);
    setIdAbierta(null);
    setParametros(
      (actuales) => {
        actuales.delete('factura');
        return actuales;
      },
      { replace: true },
    );
  }

  if (facturas.length === 0) {
    return (
      <p className="estado-vacio">
        Todavía no hay facturas registradas.
      </p>
    );
  }

  return (
    <div className="lista-facturas">
      <p className="texto-secundario">
        Almacenamiento local: las facturas se conservan en este
        navegador.
      </p>

      <section
        className="tarjeta facturas-busqueda"
        aria-label="Buscar facturas"
      >
        <h2>Buscar facturas</h2>

        <div className="facturas-busqueda__filtros">
          <label className="campo">
            <span>Proveedor</span>

            <input
              type="search"
              value={filtros.proveedor}
              placeholder="Razón social o NIT"
              onChange={(evento) =>
                cambiarFiltros({
                  ...filtros,
                  proveedor: evento.target.value,
                })
              }
            />
          </label>

          <label className="campo">
            <span>Número de factura</span>

            <input
              type="search"
              value={filtrosAplicados.numero}
              placeholder="Ej. 50"
              onChange={(evento) =>
                cambiarFiltros({
                  ...filtros,
                  numero: evento.target.value,
                })
              }
            />
          </label>

          <label className="campo">
            <span>Estado</span>

            <select
              value={filtros.estado}
              onChange={(evento) =>
                cambiarFiltros({
                  ...filtros,
                  estado:
                    evento.target.value as FiltrosFacturas['estado'],
                })
              }
            >
              <option value="">Todos los estados</option>

              {estados.map((estado) => (
                <option key={estado} value={estado}>
                  {estado === 'Registrada'
                    ? 'Registrada / remitida a matching'
                    : estado}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="btn-secundario"
            onClick={() => cambiarFiltros(FILTROS_INICIALES)}
          >
            Limpiar filtros
          </button>
        </div>

        <p
          className="texto-secundario facturas-busqueda__resultados"
          role="status"
        >
          {resultados.total === 0
            ? '0 facturas encontradas'
            : `${resultados.desde}–${resultados.hasta} de ${resultados.total} facturas`}
        </p>
      </section>

      {resultados.total === 0 && (
        <p className="estado-vacio">
          No hay facturas que coincidan con los filtros.
        </p>
      )}

      {resultados.elementos.map((factura) => {
        const importes = validarImportesFactura(
          factura.detalles,
          factura.totalDeclarado,
          factura,
        );

        const abierta = idAbiertaActual === factura.idFactura;

        const confirmarRemision =
          remisionPendiente?.id === factura.idFactura;

        const puedeRemitir =
          factura.estado === 'Borrador' &&
          !factura.remisionMatching &&
          importes.conforme;

        const orden = ordenes.find(
          (item) => item.idOrden === factura.idOrden,
        );

        // SCRUM-678: si ya se evaluó, se ofrece repetir cuando hubo una corrección o cambió una recepción.
        const reevaluacion = estadoReevaluacion(compras, factura);
        const historialMatching = historialDe(factura);
        const devolucionVigente = versionDevuelta(factura);
        const ultimaDevolucion = factura.devoluciones?.[factura.devoluciones.length - 1];
        const aprobacion = aprobacionVigente(factura);
        const ultimaAprobacion = factura.aprobaciones?.[factura.aprobaciones.length - 1];
        const aprobacionPosible = estadoAprobacion(compras, factura);

        return (
          <article
            key={factura.idFactura}
            className="tarjeta"
            id={`factura-${factura.idFactura}`}
          >
            <header className="resumen">
              <div>
                <h2>Factura {factura.numeroFactura}</h2>

                <p className="texto-secundario">
                  {factura.razonSocialProveedor}
                  {' · NIT '}
                  {factura.nitProveedor}
                  {' · '}
                  {orden?.numero ?? `Orden #${factura.idOrden}`}
                </p>
              </div>

              <span className={CLASE_ESTADO[factura.estado]}>
                {factura.estado === 'Registrada' &&
                factura.remisionMatching
                  ? 'Remitida a matching'
                  : factura.estado === 'Validada' && aprobacion
                    ? 'Aprobada'
                    : factura.estado}
              </span>
            </header>

            <dl className="cantidades">
              <div>
                <dt>Emisión</dt>
                <dd>{formatearFecha(factura.fechaEmision)}</dd>
              </div>

              <div>
                <dt>Total facturado</dt>
                <dd>{moneda(factura.total)}</dd>
              </div>

              {factura.totalDeclarado !== undefined && (
                <div>
                  <dt>Total declarado</dt>
                  <dd>{moneda(factura.totalDeclarado)}</dd>
                </div>
              )}

              <div>
                <dt>Versión</dt>
                <dd>{factura.version ?? 1}</dd>
              </div>

              <div>
                <dt>Vencimiento</dt>
                <dd>
                  {factura.fechaVencimiento
                    ? formatearFecha(factura.fechaVencimiento)
                    : '—'}
                </dd>
              </div>
            </dl>

            {factura.estado === 'Borrador' && (
              <p className="texto-secundario">
                Borrador guardado. Todavía no se ha remitido a matching.
              </p>
            )}

            {esFacturaEditable(factura) && (
              <section
                className={
                  `factura-registro__validacion ${
                    importes.conforme
                      ? 'factura-registro__validacion--ok'
                      : 'factura-registro__validacion--error'
                  }`
                }
                aria-label="Validación de importes internos"
              >
                <strong>
                  {importes.conforme
                    ? 'Importes conformes'
                    : 'Importes pendientes de corrección'}
                </strong>

                <span>
                  Total recalculado: {moneda(importes.total)}
                  {' · Impuestos adicionales: '}
                  {moneda(importes.impuestos)}
                </span>

                {importes.diferencia !== null && (
                  <span>
                    Diferencia declarada − calculada:
                    {' '}
                    {moneda(importes.diferencia)}
                  </span>
                )}

                {!importes.conforme && (
                  <ul>
                    {importes.errores.map((mensaje, i) => (
                      <li key={i}>{mensaje}</li>
                    ))}
                  </ul>
                )}

                <small>
                  {importes.conforme
                    ? 'Validación aritmética correcta; matching pendiente.'
                    : 'No está lista para remitir a matching.'}
                </small>
              </section>
            )}

            {factura.remisionMatching && (
              <section
                className="factura-registro__validacion factura-registro__validacion--ok"
                aria-label="Constancia de remisión"
              >
                <strong>Remisión registrada localmente</strong>

                <span>
                  {factura.remisionMatching.referencia}
                  {' · Versión '}
                  {factura.remisionMatching.version}
                  {' · '}
                  {factura.remisionMatching.numeroOrden}
                </span>

                <span>
                  {formatearFechaHora(
                    factura.remisionMatching.fecha,
                  )}
                </span>

                <small>
                  No se ha enviado a un servicio externo.
                </small>
              </section>
            )}

            <DetalleFactura
              factura={factura}
              numeroOrden={orden?.numero}
              importes={importes}
            />

            <div className="acciones">
              {factura.estado === 'Borrador' && (
                <button
                  type="button"
                  disabled={!puedeRemitir}
                  onClick={() =>
                    setRemisionPendiente({
                      id: factura.idFactura,
                      version: factura.version ?? 1,
                    })
                  }
                >
                  Remitir a matching
                </button>
              )}

              {esFacturaEditable(factura) && (
                <button
                  type="button"
                  className="btn-secundario"
                  onClick={() =>
                    navegar(
                      `/facturacion/registrar?editar=${factura.idFactura}`,
                    )
                  }
                >
                  Corregir factura
                </button>
              )}

              {reevaluacion.evaluable && !reevaluacion.primera && (
                <button
                  type="button"
                  disabled={!reevaluacion.motivo || !esRemitida(factura) || idEjecutando !== null}
                  onClick={() => void correrMatching(factura.idFactura)}
                >
                  {idEjecutando === factura.idFactura ? 'Ejecutando matching…' : 'Repetir matching'}
                </button>
              )}

              {reevaluacion.primera && esRemitida(factura) && (
                <button
                  type="button"
                  disabled={idEjecutando !== null}
                  onClick={() => void correrMatching(factura.idFactura)}
                >
                  {idEjecutando === factura.idFactura ? 'Ejecutando matching…' : 'Ejecutar matching'}
                </button>
              )}

              {factura.estado === 'Validada' && !aprobacion && puedeAprobar(usuario?.rol) && (
                <button
                  type="button"
                  disabled={!aprobacionPosible.aprobable}
                  aria-expanded={idAprobacion === factura.idFactura}
                  onClick={() =>
                    setIdAprobacion(idAprobacion === factura.idFactura ? null : factura.idFactura)
                  }
                >
                  Aprobar factura
                </button>
              )}

              {factura.estado === 'Validada' && aprobacion && (
                <button
                  type="button"
                  onClick={() =>
                    ejecutar(() => enviarAPagos(factura.idFactura))
                  }
                >
                  Enviar a pagos
                </button>
              )}

              {esDevolvible(factura) && puedeDevolver(usuario?.rol) && (
                <button
                  type="button"
                  className="btn-secundario"
                  aria-expanded={idDevolucion === factura.idFactura}
                  onClick={() =>
                    setIdDevolucion(idDevolucion === factura.idFactura ? null : factura.idFactura)
                  }
                >
                  Devolver para corrección
                </button>
              )}

              {factura.estado === 'Con inconsistencias' && (
                <button
                  type="button"
                  className="btn-peligro"
                  onClick={() =>
                    ejecutar(() => rechazarFactura(factura.idFactura))
                  }
                >
                  Rechazar factura
                </button>
              )}

              <button
                type="button"
                className="btn-secundario"
                onClick={() =>
                  {
                    setParametros(
                      (actuales) => {
                        actuales.delete('factura');
                        return actuales;
                      },
                      { replace: true },
                    );
                    setIdAbierta(abierta ? null : factura.idFactura);
                  }
                }
                aria-expanded={abierta}
              >
                {abierta
                  ? 'Ocultar comparación'
                  : 'Ver comparación'}
              </button>
            </div>

            {confirmarRemision &&
              remisionPendiente &&
              puedeRemitir && (
                <section
                  className="factura-registro__comparacion"
                  aria-label="Confirmar remisión"
                >
                  <h3>Confirmar remisión a matching</h3>

                  <p>
                    Factura {factura.numeroFactura}
                    {' · Versión '}
                    {remisionPendiente.version}
                    {' · '}
                    {orden?.numero ?? `Orden #${factura.idOrden}`}
                  </p>

                  <p className="texto-secundario">
                    Se registrará la remisión local de esta versión
                    y dejará de ser editable.
                  </p>

                  <div className="acciones">
                    <button
                      type="button"
                      onClick={() => {
                        ejecutar(() =>
                          remitirFactura(
                            factura.idFactura,
                            remisionPendiente.version,
                          ),
                        );

                        setRemisionPendiente(null);
                      }}
                    >
                      Confirmar remisión
                    </button>

                    <button
                      type="button"
                      className="btn-secundario"
                      onClick={() => setRemisionPendiente(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </section>
              )}

            {idDevolucion === factura.idFactura && usuario && esDevolvible(factura) && (
              <FormularioDevolucion
                factura={factura}
                usuario={usuario.nombre}
                rol={usuario.rol}
                onCerrar={() => setIdDevolucion(null)}
              />
            )}

            {devolucionVigente && (
              <ObservacionDevolucion devolucion={devolucionVigente} />
            )}

            {factura.estado === 'Validada' && !aprobacion && (
              <p className="texto-secundario" role="status">
                {aprobacionPosible.aprobable
                  ? 'Matching conforme: pendiente de aprobación del jefe de compras.'
                  : aprobacionPosible.motivo}
              </p>
            )}

            {idAprobacion === factura.idFactura && usuario && aprobacionPosible.aprobable && (
              <ConfirmacionAprobacion
                factura={factura}
                usuario={usuario.nombre}
                rol={usuario.rol}
                onCerrar={() => setIdAprobacion(null)}
              />
            )}

            {aprobacion ? (
              <ConstanciaAprobacion aprobacion={aprobacion} vigente />
            ) : (
              ultimaAprobacion && <ConstanciaAprobacion aprobacion={ultimaAprobacion} vigente={false} />
            )}

            {!devolucionVigente && ultimaDevolucion && (factura.estado === 'Borrador' || factura.estado === 'Registrada') && (
              <ObservacionDevolucion
                devolucion={ultimaDevolucion}
                titulo={`Corrige lo observado en la versión ${ultimaDevolucion.version}`}
              />
            )}

            {reevaluacion.evaluable && !reevaluacion.primera && (
              <p
                className={
                  reevaluacion.motivo
                    ? 'alerta alerta--advertencia'
                    : 'texto-secundario'
                }
                role="status"
              >
                {reevaluacion.motivo
                  ? `${reevaluacion.motivo}: el último resultado (intento ${reevaluacion.ultima?.intento}, versión ${reevaluacion.ultima?.version}) ya no está al día. Repite el matching para registrar uno nuevo.`
                  : `Resultado vigente: intento ${reevaluacion.ultima?.intento}, versión ${reevaluacion.ultima?.version}. Sin cambios desde entonces.`}
              </p>
            )}

            {abierta && (
              <DetalleMatching factura={factura} />
            )}

            {abierta && (
              <HistorialDevoluciones devoluciones={factura.devoluciones ?? []} />
            )}

            {abierta && (
              <HistorialMatching
                historial={historialMatching}
                versionActual={factura.version ?? 1}
              />
            )}

            {abierta && (
              <ConciliacionFactura
                compras={compras}
                factura={factura}
              />
            )}

            {abierta && (
              <DiferenciasProductoFactura
                compras={compras}
                factura={factura}
              />
            )}

            {abierta && (
              <DiferenciasPrecioFactura
                compras={compras}
                factura={factura}
              />
            )}
          </article>
        );
      })}

      {resultados.total > 0 && (
        <nav
          className="facturas-busqueda__paginacion"
          aria-label="Paginación de facturas"
        >
          <button
            type="button"
            className="btn-secundario"
            disabled={resultados.pagina === 1}
            onClick={() =>
              cambiarPagina(resultados.pagina - 1)
            }
          >
            Anterior
          </button>

          <span className="texto-secundario">
            Página {resultados.pagina} de {resultados.paginas}
          </span>

          <button
            type="button"
            className="btn-secundario"
            disabled={
              resultados.pagina === resultados.paginas
            }
            onClick={() =>
              cambiarPagina(resultados.pagina + 1)
            }
          >
            Siguiente
          </button>
        </nav>
      )}
    </div>
  );
}