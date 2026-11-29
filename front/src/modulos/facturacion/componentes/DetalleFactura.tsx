import { catalogos } from '../../../config/catalogos';
import {
  formatearFecha,
  formatearFechaHora,
} from '../../../utilidades/fechas';
import { moneda, redondear } from '../../../utilidades/formato';
import { validarImportesFactura } from '../servicios/importesFactura';
import type { Factura } from '../tipos';

interface Props {
  factura: Factura;
  numeroOrden?: string;
  importes: ReturnType<typeof validarImportesFactura>;
  titulo?: string;
}

/** Consulta de los datos registrados y versiones de una factura. */
export default function DetalleFactura({
  factura,
  numeroOrden,
  importes,
  titulo = 'Ver detalle de factura',
}: Props) {
  const condicion = catalogos.condicionesPagoFactura.find(
    (item) => item.codigo === factura.condicionPago,
  );

  const version = factura.version ?? 1;

  return (
    <details className="factura-registro__comparacion">
      <summary>{titulo}</summary>

      <div className="factura-registro">
        <section className="factura-registro__seccion">
          <h3>Datos del documento</h3>

          <dl className="cantidades">
            <div>
              <dt>Número de factura</dt>
              <dd>{factura.numeroFactura}</dd>
            </div>

            <div>
              <dt>Referencia interna</dt>
              <dd>#{factura.idFactura}</dd>
            </div>

            <div>
              <dt>Estado</dt>
              <dd>
                {factura.estado === 'Registrada' &&
                factura.remisionMatching
                  ? 'Remitida a matching'
                  : factura.estado}
              </dd>
            </div>

            <div>
              <dt>Versión registrada</dt>
              <dd>{version}</dd>
            </div>

            <div>
              <dt>Fecha de emisión</dt>
              <dd>{formatearFecha(factura.fechaEmision)}</dd>
            </div>

            <div>
              <dt>Fecha de registro</dt>
              <dd>{formatearFecha(factura.fechaRegistro)}</dd>
            </div>

            {factura.fechaVersion && (
              <div>
                <dt>Fecha de versión</dt>
                <dd>{formatearFecha(factura.fechaVersion)}</dd>
              </div>
            )}

            <div>
              <dt>Condición de pago</dt>
              <dd>
                {condicion?.nombre ?? factura.condicionPago}
              </dd>
            </div>

            <div>
              <dt>Vencimiento</dt>
              <dd>
                {factura.fechaVencimiento
                  ? formatearFecha(factura.fechaVencimiento)
                  : '—'}
              </dd>
            </div>

            <div>
              <dt>Moneda</dt>
              <dd>{factura.moneda ?? 'BOB'} · Bolivianos</dd>
            </div>
          </dl>
        </section>

        <section className="factura-registro__seccion">
          <h3>Referencias de la compra</h3>

          <dl className="cantidades">
            <div>
              <dt>Proveedor</dt>
              <dd>{factura.razonSocialProveedor}</dd>
            </div>

            <div>
              <dt>NIT</dt>
              <dd>{factura.nitProveedor}</dd>
            </div>

            <div>
              <dt>Referencia del proveedor</dt>
              <dd>#{factura.idProveedor}</dd>
            </div>

            <div>
              <dt>Orden de compra</dt>
              <dd>
                {numeroOrden ?? `Orden #${factura.idOrden}`}
              </dd>
            </div>
          </dl>
        </section>

        <section className="factura-registro__seccion">
          <h3>Productos facturados</h3>

          <div className="tabla-contenedor">
            <table aria-label="Líneas registradas de la factura">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th>Precio unitario</th>
                  <th>Descuento</th>
                  <th>Subtotal neto</th>
                  <th>Impuesto adicional</th>
                  <th>Total línea</th>
                </tr>
              </thead>

              <tbody>
                {factura.detalles.map((detalle) => (
                  <tr key={detalle.idDetalleOrden}>
                    <td>{detalle.descripcion}</td>
                    <td>{detalle.cantidad}</td>
                    <td>{moneda(detalle.precioUnitario)}</td>
                    <td>{moneda(detalle.descuento ?? 0)}</td>
                    <td>{moneda(detalle.subtotal)}</td>
                    <td>
                      {moneda(detalle.impuestoAdicional ?? 0)}
                    </td>
                    <td>
                      {moneda(
                        redondear(
                          detalle.subtotal +
                            (detalle.impuestoAdicional ?? 0),
                        ),
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="factura-registro__seccion">
          <h3>Resumen de importes</h3>

          <dl className="factura-registro__resumen">
            <div>
              <dt>Subtotal bruto</dt>
              <dd>
                {moneda(factura.subtotalBruto ?? importes.bruto)}
              </dd>
            </div>

            <div>
              <dt>Descuentos</dt>
              <dd>
                {moneda(
                  factura.descuentoTotal ?? importes.descuentos,
                )}
              </dd>
            </div>

            <div>
              <dt>Impuestos adicionales</dt>
              <dd>
                {moneda(factura.impuestoTotal ?? importes.impuestos)}
              </dd>
            </div>

            <div>
              <dt>Total declarado</dt>
              <dd>
                {factura.totalDeclarado === undefined
                  ? 'No registrado'
                  : moneda(factura.totalDeclarado)}
              </dd>
            </div>

            <div>
              <dt>Total recalculado</dt>
              <dd>{moneda(importes.total)}</dd>
            </div>

            <div className="factura-registro__total">
              <dt>Total registrado</dt>
              <dd>{moneda(factura.total)}</dd>
            </div>
          </dl>

          <p className="texto-secundario">
            {importes.conforme
              ? 'Importes internos conformes.'
              : 'Importes internos pendientes de revisión.'}
          </p>
        </section>

        {factura.remisionMatching && (
          <section className="factura-registro__seccion">
            <h3>Remisión a matching (local)</h3>

            <dl className="cantidades">
              <div>
                <dt>Referencia</dt>
                <dd>{factura.remisionMatching.referencia}</dd>
              </div>

              <div>
                <dt>Versión remitida</dt>
                <dd>{factura.remisionMatching.version}</dd>
              </div>

              <div>
                <dt>Orden de compra</dt>
                <dd>{factura.remisionMatching.numeroOrden}</dd>
              </div>

              <div>
                <dt>Fecha de remisión</dt>
                <dd>
                  {formatearFechaHora(
                    factura.remisionMatching.fecha,
                  )}
                </dd>
              </div>
            </dl>
          </section>
        )}

        {Boolean(factura.historialVersiones?.length) && (
          <section className="factura-registro__seccion">
            <h3>Historial de versiones</h3>

            {[...(factura.historialVersiones ?? [])]
              .reverse()
              .map((anterior) => (
                <DetalleFactura
                  key={anterior.version ?? 1}
                  factura={anterior}
                  numeroOrden={numeroOrden}
                  importes={validarImportesFactura(
                    anterior.detalles,
                    anterior.totalDeclarado,
                    anterior,
                  )}
                  titulo={
                    `Versión ${anterior.version ?? 1} · ` +
                    `${formatearFecha(
                      anterior.fechaVersion ?? anterior.fechaRegistro,
                    )} · ${moneda(anterior.total)}`
                  }
                />
              ))}
          </section>
        )}
      </div>
    </details>
  );
}