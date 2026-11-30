import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCompras } from '../../../estado/useCompras';
import { formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { aprobacionVigente } from '../servicios/aprobacionFactura';
import { consultarRespuestasFactura } from '../servicios/respuestasFacturacionApi';
import type { RespuestaFacturacion } from '../tipos';
import './RespuestasFacturacion.css';

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo consultar la respuesta de Facturación.';
}

function ordenarRespuestas(
  respuestas: readonly RespuestaFacturacion[],
): RespuestaFacturacion[] {
  return [...respuestas].sort(
    (primera, segunda) =>
      Date.parse(segunda.fechaRecepcionErp) -
      Date.parse(primera.fechaRecepcionErp),
  );
}

export default function RespuestasFacturacion() {
  const compras = useCompras();
  const [consultasFinalizadas, setConsultasFinalizadas] = useState<Set<number>>(
    () => new Set(),
  );
  const [errores, setErrores] = useState<Map<number, string>>(() => new Map());
  const [actualizacion, setActualizacion] = useState(0);

  const idsFacturasConsulta = useMemo(
    () =>
      Array.from(
        new Set([
          ...compras.facturas
            .filter((factura) => aprobacionVigente(factura))
            .map((factura) => factura.idFactura),
          ...compras.solicitudesEnvioFacturacion.map(
            (solicitud) => solicitud.idFactura,
          ),
          ...compras.respuestasFacturacion.map(
            (respuesta) => respuesta.idFactura,
          ),
        ]),
      ).sort((a, b) => a - b),
    [
      compras.facturas,
      compras.solicitudesEnvioFacturacion,
      compras.respuestasFacturacion,
    ],
  );
  const claveFacturas = idsFacturasConsulta.join(',');

  useEffect(() => {
    let vigente = true;
    if (idsFacturasConsulta.length === 0) return;

    void Promise.all(
      idsFacturasConsulta.map(async (idFactura) => {
        try {
          await consultarRespuestasFactura(idFactura);
          return { idFactura, error: '' };
        } catch (fallo) {
          return { idFactura, error: errorDe(fallo) };
        }
      }),
    ).then((resultados) => {
      if (!vigente) return;
      setErrores(
        new Map(
          resultados
            .filter((resultado) => resultado.error)
            .map(({ idFactura, error }) => [idFactura, error]),
        ),
      );
      setConsultasFinalizadas((actual) => {
        const siguiente = new Set(actual);
        idsFacturasConsulta.forEach((idFactura) => siguiente.add(idFactura));
        return siguiente;
      });
    });

    return () => {
      vigente = false;
    };
  }, [actualizacion, claveFacturas, idsFacturasConsulta]);

  const respuestas = ordenarRespuestas(compras.respuestasFacturacion);
  const consultasPendientes = idsFacturasConsulta.filter(
    (idFactura) => !consultasFinalizadas.has(idFactura),
  );

  function actualizarResultados() {
    setErrores(new Map());
    setConsultasFinalizadas(new Set());
    setActualizacion((actual) => actual + 1);
  }

  return (
    <div className="respuestas-facturacion">
      <section className="tarjeta">
        <h2>Respuestas de Facturación</h2>
        <p>
          Consulta el resultado de negocio que el backend recibió para las
          solicitudes publicadas. Una factura enviada no se considera aceptada
          hasta que exista una respuesta correlacionada válida.
        </p>
        <p className="respuestas-facturacion__aviso">
          La suscripción Pub/Sub y el registro de respuestas corresponden al
          backend. Esta pantalla solo consulta el endpoint existente; no simula
          respuestas ni modifica las facturas originales.
        </p>
        <button
          type="button"
          className="btn-secundario"
          onClick={actualizarResultados}
          disabled={consultasPendientes.length > 0}
        >
          Actualizar respuestas
        </button>
      </section>

      {consultasPendientes.length > 0 && (
        <p className="texto-secundario" role="status">
          Consultando respuestas de {consultasPendientes.length} factura(s)…
        </p>
      )}

      {errores.size > 0 && (
        <section className="alerta alerta--error" role="alert">
          <strong>No fue posible actualizar todas las respuestas.</strong>
          <ul>
            {Array.from(errores, ([idFactura, mensaje]) => (
              <li key={idFactura}>
                Factura #{idFactura}: {mensaje}
              </li>
            ))}
          </ul>
          {respuestas.length > 0 && (
            <p>
              Se conserva la última respuesta consultada correctamente mientras
              el servicio no esté disponible.
            </p>
          )}
        </section>
      )}

      {respuestas.length > 0 ? (
        respuestas.map((respuesta) => (
          <article
            className={`tarjeta respuestas-facturacion__tarjeta respuestas-facturacion__tarjeta--${respuesta.resultado.toLowerCase()}`}
            key={respuesta.idRespuesta}
          >
            <header className="resumen">
              <div>
                <h3>
                  Factura {respuesta.numeroFactura} ·{' '}
                  {respuesta.razonSocialProveedor}
                </h3>
                <p className="texto-secundario">
                  Orden #{respuesta.idOrden} · Total{' '}
                  {respuesta.montoTotalFactura === null
                    ? 'No informado'
                    : moneda(respuesta.montoTotalFactura)}
                </p>
              </div>
              <span
                className={
                  respuesta.resultado === 'ACEPTADA'
                    ? 'etiqueta etiqueta--exito'
                    : 'etiqueta etiqueta--error'
                }
              >
                {respuesta.resultado === 'ACEPTADA'
                  ? 'Aceptada por Facturación'
                  : 'Rechazada por Facturación'}
              </span>
            </header>

            <dl className="respuestas-facturacion__datos">
              <div>
                <dt>Solicitud de envío</dt>
                <dd>#{respuesta.idSolicitud}</dd>
              </div>
              <div>
                <dt>Correlation ID</dt>
                <dd>{respuesta.correlationId}</dd>
              </div>
              <div>
                <dt>Event ID original</dt>
                <dd>{respuesta.eventIdOriginal}</dd>
              </div>
              <div>
                <dt>Evento de respuesta</dt>
                <dd>{respuesta.responseEventId}</dd>
              </div>
              <div>
                <dt>Versión de factura</dt>
                <dd>{respuesta.versionFactura}</dd>
              </div>
              <div>
                <dt>Estado de procesamiento</dt>
                <dd>{respuesta.estadoSolicitud}</dd>
              </div>
              <div>
                <dt>Respuesta externa</dt>
                <dd>
                  {respuesta.fechaRespuestaExterna
                    ? formatearFechaHora(respuesta.fechaRespuestaExterna)
                    : 'Fecha no informada'}
                </dd>
              </div>
              <div>
                <dt>Recibida por el ERP</dt>
                <dd>{formatearFechaHora(respuesta.fechaRecepcionErp)}</dd>
              </div>
              {respuesta.codigoExternoFacturacion && (
                <div>
                  <dt>Código de Facturación</dt>
                  <dd>{respuesta.codigoExternoFacturacion}</dd>
                </div>
              )}
              {respuesta.saldoPendienteFactura !== null && (
                <div>
                  <dt>Saldo reportado</dt>
                  <dd>{moneda(respuesta.saldoPendienteFactura)}</dd>
                </div>
              )}
            </dl>

            {respuesta.resultado === 'RECHAZADA' && (
              <p className="respuestas-facturacion__motivo">
                <strong>Motivo del rechazo:</strong> {respuesta.motivo}
              </p>
            )}

            <nav
              className="respuestas-facturacion__enlaces"
              aria-label={`Trazabilidad de factura ${respuesta.numeroFactura}`}
            >
              <Link to={`/facturacion/validacion?factura=${respuesta.idFactura}`}>
                Ver factura original
              </Link>
              <Link
                to={`/facturacion/envio-facturacion#solicitud-${respuesta.idSolicitud}`}
              >
                Ver solicitud de envío #{respuesta.idSolicitud}
              </Link>
            </nav>
          </article>
        ))
      ) : consultasPendientes.length === 0 && errores.size === 0 ? (
        <p className="estado-vacio">
          {idsFacturasConsulta.length === 0
            ? 'Todavía no hay facturas aprobadas ni solicitudes de envío para consultar.'
            : 'No hay respuestas de Facturación registradas para las solicitudes consultadas.'}
        </p>
      ) : null}
    </div>
  );
}
