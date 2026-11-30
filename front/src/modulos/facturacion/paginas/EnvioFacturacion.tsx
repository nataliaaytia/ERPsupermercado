import { useEffect, useMemo, useState } from 'react';
import { useCompras } from '../../../estado/useCompras';
import { obtenerCompras, notificarMensaje } from '../../../estado/almacenCompras';
import { useSesion } from '../../../contexto/SesionContext';
import { formatearFecha, formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import type { Factura, SolicitudEnvioFacturacion } from '../tipos';
import { aprobacionVigente } from '../servicios/aprobacionFactura';
import {
  consultarEnviosFactura,
  enviarFacturaAFacturacion,
} from '../servicios/envioFacturacionApi';
import './EnvioFacturacion.css';

interface FacturaAprobada {
  factura: Factura;
  version: number;
  referenciaAprobacion: string;
  intentoMatching: number;
}

const ESTADOS_VALIDOS: Factura['estado'][] = ['Validada', 'Enviada a pagos'];

function claveEnvio(idFactura: number, version: number): string {
  return `${idFactura}:${version}`;
}

function errorDe(fallo: unknown): string {
  return fallo instanceof Error
    ? fallo.message
    : 'No se pudo completar la operación de envío.';
}

function obtenerEnvio(
  envios: readonly SolicitudEnvioFacturacion[],
  factura: FacturaAprobada,
): SolicitudEnvioFacturacion | undefined {
  return envios.find(
    (envio) =>
      envio.idFactura === factura.factura.idFactura &&
      envio.versionFactura === factura.version,
  );
}

function ResumenSolicitud({
  envio,
}: {
  envio: SolicitudEnvioFacturacion;
}) {
  return (
    <dl className="envio-facturacion__solicitud">
      <div>
        <dt>Solicitud</dt>
        <dd>#{envio.idSolicitud}</dd>
      </div>
      <div>
        <dt>Event ID</dt>
        <dd>{envio.eventId}</dd>
      </div>
      <div>
        <dt>Correlation ID</dt>
        <dd>{envio.correlationId}</dd>
      </div>
      <div>
        <dt>Intentos de publicación</dt>
        <dd>{envio.intentos}</dd>
      </div>
      {envio.messageIdPubSub && (
        <div>
          <dt>Mensaje Pub/Sub</dt>
          <dd>{envio.messageIdPubSub}</dd>
        </div>
      )}
      {envio.fechaPublicacion && (
        <div>
          <dt>Publicada</dt>
          <dd>{formatearFechaHora(envio.fechaPublicacion)}</dd>
        </div>
      )}
      {envio.estadoPublicacion === 'Error de publicación' && (
        <div className="envio-facturacion__detalle-error">
          <dt>Detalle del backend</dt>
          <dd>{envio.mensaje}</dd>
        </div>
      )}
    </dl>
  );
}

export default function EnvioFacturacion() {
  const compras = useCompras();
  const { usuario } = useSesion();
  const [confirmacion, setConfirmacion] = useState<string | null>(null);
  const [enviosEnCurso, setEnviosEnCurso] = useState<Set<string>>(
    () => new Set(),
  );
  const [consultasFinalizadas, setConsultasFinalizadas] = useState<Set<string>>(
    () => new Set(),
  );
  const [error, setError] = useState('');

  const facturasAprobadas = useMemo(
    () =>
      compras.facturas.flatMap((factura) => {
        if (!ESTADOS_VALIDOS.includes(factura.estado)) return [];
        const aprobacion = aprobacionVigente(factura);
        if (!aprobacion) return [];
        return [
          {
            factura,
            version: aprobacion.version,
            referenciaAprobacion: aprobacion.referencia,
            intentoMatching: aprobacion.intentoMatching,
          },
        ];
      }),
    [compras.facturas],
  );

  useEffect(() => {
    let vigente = true;
    if (facturasAprobadas.length === 0) return;

    void (async () => {
      const resultados = await Promise.all(
        facturasAprobadas.map(async ({ factura }) => {
          try {
            await consultarEnviosFactura(factura.idFactura);
            return { idFactura: factura.idFactura, error: '' };
          } catch (fallo) {
            return {
              idFactura: factura.idFactura,
              error: errorDe(fallo),
            };
          }
        }),
      );
      if (!vigente) return;

      const fallidos = resultados.filter((resultado) => resultado.error);
      setError(
        fallidos.length > 0
          ? `No se pudo consultar el historial de envío para ${fallidos.length} factura(s): ${fallidos
              .map((resultado) => resultado.error)
              .join(' ')}`
          : '',
      );
      setConsultasFinalizadas((actual) => {
        const siguiente = new Set(actual);
        facturasAprobadas.forEach((fila) => {
          siguiente.add(claveEnvio(fila.factura.idFactura, fila.version));
        });
        return siguiente;
      });
    })();

    return () => {
      vigente = false;
    };
  }, [facturasAprobadas]);

  async function confirmarEnvio(fila: FacturaAprobada) {
    const key = claveEnvio(fila.factura.idFactura, fila.version);
    setError('');
    setConfirmacion(null);
    setEnviosEnCurso((actual) => new Set(actual).add(key));

    try {
      const facturaActual = obtenerCompras().facturas.find(
        (factura) => factura.idFactura === fila.factura.idFactura,
      );
      const aprobacionActual = facturaActual && aprobacionVigente(facturaActual);
      if (
        !facturaActual ||
        (facturaActual.version ?? 1) !== fila.version ||
        !ESTADOS_VALIDOS.includes(facturaActual.estado) ||
        aprobacionActual?.referencia !== fila.referenciaAprobacion
      ) {
        throw new Error(
          'La versión o su aprobación cambiaron. Actualiza la vista antes de enviarla.',
        );
      }

      const envio = await enviarFacturaAFacturacion(
        fila.factura.idFactura,
        usuario?.usuario ?? usuario?.nombre,
      );
      if (envio.estadoPublicacion === 'Error de publicación') {
        const mensaje =
          envio.mensaje || 'El backend informó un error de publicación.';
        setError(mensaje);
        notificarMensaje(mensaje, 'error');
      } else if (envio.versionFactura !== fila.version) {
        const mensaje =
          `El backend respondió para la versión ${envio.versionFactura}, no para la versión ${fila.version} mostrada. ` +
          'Verifica la factura en el servidor.';
        setError(mensaje);
        notificarMensaje(mensaje, 'error');
      } else {
        notificarMensaje(
          envio.estadoPublicacion === 'Publicada'
            ? envio.mensaje
            : 'La solicitud se registró y está pendiente de publicación.',
          'exito',
        );
      }
    } catch (fallo) {
      let mensaje = errorDe(fallo);
      try {
        await consultarEnviosFactura(fila.factura.idFactura);
      } catch (falloConsulta) {
        mensaje += ` No se pudo confirmar el estado persistido: ${errorDe(falloConsulta)}`;
      }
      setError(mensaje);
      notificarMensaje(mensaje, 'error');
    } finally {
      setEnviosEnCurso((actual) => {
        const siguiente = new Set(actual);
        siguiente.delete(key);
        return siguiente;
      });
    }
  }

  return (
    <div className="envio-facturacion">
      <section className="tarjeta">
        <h2>Envío de facturas aprobadas a Facturación</h2>
        <p>
          Consulta las versiones aprobadas vigentes. Al confirmar, el frontend
          solicita al backend el registro y la publicación; el estado mostrado
          proviene de la respuesta del microservicio.
        </p>
        <p className="envio-facturacion__aviso">
          Una publicación confirmada no significa que el sistema externo haya
          recibido o procesado la factura. Ese resultado requiere una respuesta
          correlacionada independiente.
        </p>
        {error && (
          <p className="alerta alerta--error" role="alert">
            {error}
          </p>
        )}
      </section>

      {facturasAprobadas.length === 0 ? (
        <p className="estado-vacio">
          No hay facturas validadas o enviadas a pagos con aprobación vigente.
        </p>
      ) : (
        facturasAprobadas.map((fila) => {
          const factura = fila.factura;
          const orden = compras.ordenes.find(
            (item) => item.idOrden === factura.idOrden,
          );
          const envio = obtenerEnvio(
            compras.solicitudesEnvioFacturacion,
            fila,
          );
          const key = claveEnvio(factura.idFactura, fila.version);
          const enCurso = enviosEnCurso.has(key);
          const puedeReintentar =
            envio?.estadoPublicacion === 'Error de publicación' ||
            envio?.estadoPublicacion === 'Pendiente de publicación';
          const confirmar = confirmacion === key;

          return (
            <article
              className="tarjeta envio-facturacion__tarjeta"
              key={key}
              id={envio ? `solicitud-${envio.idSolicitud}` : undefined}
            >
              <header className="resumen">
                <div>
                  <h3>Factura {factura.numeroFactura}</h3>
                  <p className="texto-secundario">
                    {factura.razonSocialProveedor} · NIT {factura.nitProveedor}
                    {' · '}
                    {orden?.numero ?? `Orden #${factura.idOrden}`}
                  </p>
                </div>
                <span className="etiqueta etiqueta--exito">
                  Aprobación vigente
                </span>
              </header>

              <dl className="envio-facturacion__datos">
                <div>
                  <dt>Versión a enviar</dt>
                  <dd>{fila.version}</dd>
                </div>
                <div>
                  <dt>Referencia de aprobación</dt>
                  <dd>{fila.referenciaAprobacion}</dd>
                </div>
                <div>
                  <dt>Matching aprobado</dt>
                  <dd>Intento {fila.intentoMatching}</dd>
                </div>
                <div>
                  <dt>Fecha de emisión</dt>
                  <dd>{formatearFecha(factura.fechaEmision)}</dd>
                </div>
                <div>
                  <dt>Total</dt>
                  <dd>{moneda(factura.total)}</dd>
                </div>
                <div>
                  <dt>Estado de factura</dt>
                  <dd>{factura.estado}</dd>
                </div>
              </dl>

              <section
                className={`envio-facturacion__estado ${
                  envio?.estadoPublicacion === 'Error de publicación'
                    ? 'envio-facturacion__estado--error'
                    : ''
                }`}
                aria-label="Estado de la solicitud"
                aria-live="polite"
              >
                <strong>
                  {enCurso
                    ? 'Pendiente de envío'
                    : envio?.estadoPublicacion ?? 'Pendiente de envío'}
                </strong>
                {envio ? (
                  <ResumenSolicitud envio={envio} />
                ) : (
                  <p>
                    {!consultasFinalizadas.has(key)
                      ? 'Consultando solicitudes anteriores…'
                      : 'Todavía no hay una solicitud registrada para esta versión.'}
                  </p>
                )}
              </section>

              <div className="acciones">
                {envio?.estadoPublicacion !== 'Publicada' && (
                  <button
                    type="button"
                    disabled={enCurso}
                    onClick={() => setConfirmacion(key)}
                  >
                    {puedeReintentar
                      ? 'Reintentar publicación'
                      : 'Enviar a Facturación'}
                  </button>
                )}
                {puedeReintentar && (
                  <p className="texto-secundario">
                    El backend debe reutilizar la solicitud y el eventId
                    originales al reintentar.
                  </p>
                )}
              </div>

              {confirmar && (
                <section
                  className="envio-facturacion__confirmacion"
                  aria-label="Confirmación de envío"
                >
                  <h4>
                    {puedeReintentar
                      ? 'Confirmar reintento de publicación'
                      : 'Confirmar envío a Facturación'}
                  </h4>
                  <p>
                    Se enviará la factura {factura.numeroFactura}, versión{' '}
                    {fila.version}, aprobación {fila.referenciaAprobacion}.
                    {puedeReintentar &&
                      ' El backend debe conservar los identificadores de la solicitud existente.'}
                  </p>
                  <div className="acciones">
                    <button
                      type="button"
                      disabled={enCurso}
                      onClick={() => void confirmarEnvio(fila)}
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      className="btn-secundario"
                      onClick={() => setConfirmacion(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </section>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}
