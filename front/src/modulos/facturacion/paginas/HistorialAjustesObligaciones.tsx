import { useEffect, useMemo, useState } from 'react';
import { useSesion } from '../../../contexto/SesionContext';
import { useCompras } from '../../../estado/useCompras';
import { formatearFecha, formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { consultarHistorialAjustesObligacion } from '../servicios/aplicacionNotaCreditoApi';
import type {
  AplicacionNotaCreditoApi,
  HistorialAjustesObligacionApi,
  NotaAjusteObligacionApi,
} from '../tipos';
import './HistorialAjustesObligaciones.css';

interface EstadoConsulta {
  clave: string;
  historial: HistorialAjustesObligacionApi | null;
  error: string;
}

interface FilaAjuste {
  nota: NotaAjusteObligacionApi;
  movimiento?: AplicacionNotaCreditoApi;
}

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo consultar el historial de ajustes.';
}

function etiquetaNota(estado: NotaAjusteObligacionApi['estado']): string {
  switch (estado) {
    case 'PENDIENTE':
      return 'Pendiente de validación';
    case 'VALIDADA':
      return 'Pendiente de aplicación';
    case 'APLICADA':
      return 'Aplicada';
    case 'ANULADA':
      return 'Anulada';
  }
}

function claseEstado(estado: NotaAjusteObligacionApi['estado']): string {
  if (estado === 'APLICADA') return 'etiqueta etiqueta--exito';
  if (estado === 'VALIDADA') return 'etiqueta etiqueta--info';
  if (estado === 'ANULADA') return 'etiqueta etiqueta--error';
  return 'etiqueta etiqueta--advertencia';
}

function filasCronologicas(
  historial: HistorialAjustesObligacionApi,
): FilaAjuste[] {
  const movimientosPorNota = new Map(
    historial.movimientosFinancieros.map((movimiento) => [
      movimiento.idNota,
      movimiento,
    ]),
  );

  return historial.notasCredito
    .map((nota) => ({
      nota,
      movimiento: movimientosPorNota.get(nota.idNota),
    }))
    .sort((primera, segunda) => {
      const fechaPrimera =
        primera.movimiento?.fechaAplicacion ?? primera.nota.fechaNota;
      const fechaSegunda =
        segunda.movimiento?.fechaAplicacion ?? segunda.nota.fechaNota;
      return (
        Date.parse(fechaSegunda) - Date.parse(fechaPrimera) ||
        segunda.nota.idNota - primera.nota.idNota
      );
    });
}

export default function HistorialAjustesObligaciones() {
  const compras = useCompras();
  const { usuario } = useSesion();
  const [idFacturaSeleccionada, setIdFacturaSeleccionada] = useState('');
  const [revision, setRevision] = useState(0);
  const [consulta, setConsulta] = useState<EstadoConsulta>({
    clave: '',
    historial: null,
    error: '',
  });

  const facturas = useMemo(
    () =>
      Array.from(
        new Map(
          compras.facturas.map((factura) => [factura.idFactura, factura]),
        ).values(),
      ).sort((primera, segunda) =>
        primera.numeroFactura.localeCompare(segunda.numeroFactura),
      ),
    [compras.facturas],
  );
  const idFactura = Number(idFacturaSeleccionada);
  const rolUsuario = usuario?.rol.trim() ?? '';
  const claveConsulta = idFacturaSeleccionada
    ? `${idFacturaSeleccionada}:${rolUsuario}:${revision}`
    : '';
  const cargando =
    Boolean(idFacturaSeleccionada) && consulta.clave !== claveConsulta;
  const historial =
    consulta.clave === claveConsulta ? consulta.historial : null;
  const error = consulta.clave === claveConsulta ? consulta.error : '';
  const filas = historial ? filasCronologicas(historial) : [];

  useEffect(() => {
    let vigente = true;
    if (!idFacturaSeleccionada) return;

    void consultarHistorialAjustesObligacion(idFactura, rolUsuario)
      .then((resultado) => {
        if (!vigente) return;
        setConsulta({
          clave: claveConsulta,
          historial: resultado,
          error: '',
        });
      })
      .catch((fallo: unknown) => {
        if (!vigente) return;
        setConsulta({
          clave: claveConsulta,
          historial: null,
          error: errorDe(fallo),
        });
      });

    return () => {
      vigente = false;
    };
  }, [claveConsulta, idFactura, idFacturaSeleccionada, rolUsuario]);

  return (
    <div className="historial-ajustes-obligaciones">
      <section className="tarjeta">
        <h2>Historial de ajustes de obligaciones</h2>
        <p>
          Consulta las notas y movimientos confirmados por Facturación. Esta
          vista es de solo lectura y no calcula saldos ni modifica registros.
        </p>
        <label className="campo">
          Obligación / factura de compra
          <select
            value={idFacturaSeleccionada}
            onChange={(evento) => setIdFacturaSeleccionada(evento.target.value)}
          >
            <option value="">Selecciona una factura</option>
            {facturas.map((factura) => (
              <option key={factura.idFactura} value={factura.idFactura}>
                {factura.numeroFactura} · {factura.razonSocialProveedor} ·
                {' '}Factura #{factura.idFactura}
              </option>
            ))}
          </select>
        </label>
        <div className="acciones">
          <button
            type="button"
            className="btn-secundario"
            onClick={() => setRevision((actual) => actual + 1)}
            disabled={!idFacturaSeleccionada || cargando}
          >
            Actualizar historial
          </button>
        </div>
      </section>

      {facturas.length === 0 && (
        <p className="estado-vacio">
          No hay facturas disponibles en el catálogo local para seleccionar.
        </p>
      )}

      {cargando && (
        <p className="texto-secundario" role="status">
          Consultando la obligación y sus ajustes en Facturación…
        </p>
      )}

      {!cargando && error && (
        <p className="alerta alerta--error" role="alert">
          No se pudo consultar el historial: {error}
        </p>
      )}

      {!cargando && !error && historial && (
        <article className="tarjeta historial-ajustes-obligaciones__detalle">
          <header className="resumen">
            <div>
              <h3>
                Factura {historial.numeroFactura} ·{' '}
                {historial.razonSocialProveedor}
              </h3>
              <p className="texto-secundario">
                Obligación #{historial.idFactura} · Proveedor #
                {historial.idProveedor} · Orden #{historial.idOrden}
              </p>
            </div>
            <span className="etiqueta etiqueta--info">
              {historial.estadoFactura}
            </span>
          </header>

          <dl className="historial-ajustes-obligaciones__datos">
            <div>
              <dt>Factura de compra</dt>
              <dd>
                {historial.numeroFactura} · #{historial.idFactura}
              </dd>
            </div>
            <div>
              <dt>Proveedor</dt>
              <dd>
                {historial.razonSocialProveedor} · #{historial.idProveedor}
              </dd>
            </div>
            <div>
              <dt>Fecha de emisión</dt>
              <dd>{formatearFecha(historial.fechaEmision)}</dd>
            </div>
            <div>
              <dt>Importe original</dt>
              <dd>{moneda(historial.montoOriginalFactura)}</dd>
            </div>
            <div>
              <dt>Saldo actual</dt>
              <dd>
                {historial.permisoVerSaldo &&
                historial.saldoResultante !== null
                  ? moneda(historial.saldoResultante)
                  : 'No disponible según permisos'}
              </dd>
            </div>
            <div>
              <dt>Notas aplicadas / pendientes</dt>
              <dd>
                {historial.cantidadMovimientosAplicados} aplicadas ·{' '}
                {historial.cantidadNotasTotal -
                  historial.cantidadMovimientosAplicados}{' '}
                sin movimiento aplicado
              </dd>
            </div>
          </dl>

          {filas.length === 0 ? (
            <p className="estado-vacio">
              Esta obligación todavía no tiene notas ni movimientos de ajuste.
            </p>
          ) : (
            <div className="tabla-contenedor">
              <table className="historial-ajustes-obligaciones__tabla">
                <thead>
                  <tr>
                    <th>Nota</th>
                    <th>Factura relacionada</th>
                    <th>Importe de la nota</th>
                    <th>Importe aplicado</th>
                    <th>Estado</th>
                    <th>Emisión</th>
                    <th>Aplicación</th>
                    <th>Movimiento</th>
                    <th>Saldo resultante</th>
                  </tr>
                </thead>
                <tbody>
                  {filas.map(({ nota, movimiento }) => (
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
                      <td>
                        {historial.numeroFactura} · #{historial.idFactura}
                      </td>
                      <td>{moneda(nota.monto)}</td>
                      <td>
                        {movimiento ? moneda(movimiento.montoDescontado) : '—'}
                      </td>
                      <td>
                        <span className={claseEstado(nota.estado)}>
                          {etiquetaNota(nota.estado)}
                        </span>
                      </td>
                      <td>{formatearFecha(nota.fechaNota)}</td>
                      <td>
                        {movimiento
                          ? formatearFechaHora(movimiento.fechaAplicacion)
                          : '—'}
                      </td>
                      <td>
                        {movimiento ? `#${movimiento.idMovimiento}` : '—'}
                      </td>
                      <td>
                        {movimiento && historial.permisoVerSaldo
                          ? moneda(movimiento.saldoNuevo)
                          : movimiento
                            ? 'No disponible según permisos'
                            : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!historial.permisoVerSaldo && (
            <p className="historial-ajustes-obligaciones__permiso" role="note">
              Los importes de los documentos y movimientos devueltos se muestran
              según el contrato del backend; el saldo actual y el saldo
              resultante de cada movimiento están ocultos por permisos.
            </p>
          )}
        </article>
      )}
    </div>
  );
}
