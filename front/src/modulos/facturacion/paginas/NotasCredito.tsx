import { useState, type FormEvent } from 'react';
import { useCompras } from '../../../estado/useCompras';
import { notificarMensaje } from '../../../estado/almacenCompras';
import { fechaHoy, formatearFecha } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import {
  devolucionesDeFactura,
  facturasAjustables,
} from '../servicios/notasCredito';
import type { DatosRegistroNotaCredito } from '../tipos';
import { registrarNotaCreditoApi } from '../servicios/notasCreditoApi';
import './NotasCredito.css';

export default function NotasCredito() {
  const compras = useCompras();
  const [idProveedor, setIdProveedor] = useState('');
  const [idFactura, setIdFactura] = useState('');
  const [numeroNota, setNumeroNota] = useState('');
  const [fechaEmision, setFechaEmision] = useState(fechaHoy());
  const [importe, setImporte] = useState('');
  const [motivo, setMotivo] = useState('');
  const [idDevolucion, setIdDevolucion] = useState('');
  const [error, setError] = useState('');

  const facturas = idProveedor
    ? facturasAjustables(compras, Number(idProveedor))
    : [];
  const factura = facturas.find((item) => String(item.idFactura) === idFactura);
  const devoluciones = factura ? devolucionesDeFactura(compras, factura) : [];

  const [guardando, setGuardando] = useState(false);

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (guardando) return;
    setError('');
    setGuardando(true);

    const datos: DatosRegistroNotaCredito = {
      numeroNota,
      idProveedor: Number(idProveedor),
      idFactura: Number(idFactura),
      fechaEmision,
      importe,
      ...(motivo.trim() ? { motivo } : {}),
      ...(idDevolucion ? { idDevolucion } : {}),
    };

    try {
      await registrarNotaCreditoApi(datos);
      setNumeroNota('');
      setFechaEmision(fechaHoy());
      setImporte('');
      setMotivo('');
      setIdDevolucion('');
    } catch (fallo) {
      const mensaje =
        fallo instanceof Error
          ? fallo.message
          : 'No se pudo registrar la nota de crédito.';
      setError(mensaje);
      notificarMensaje(mensaje, 'error');
    } finally {
      setGuardando(false);
    }
  }

  const notasOrdenadas = [...compras.notasCredito].sort(
    (a, b) => b.idNotaCredito - a.idNotaCredito,
  );

  return (
    <div className="notas-credito">
      <section className="tarjeta">
        <h2>Registrar nota de crédito de proveedor</h2>
        <p>
          Registra el ajuste asociado a una factura. La nota quedará pendiente
          de aplicación y no modificará el importe de la factura.
        </p>

        {compras.proveedores.length === 0 && (
          <p className="estado-vacio">
            No hay proveedores disponibles. Carga o sincroniza el catálogo de
            proveedores antes de registrar una nota.
          </p>
        )}
        {idProveedor && facturas.length === 0 && (
          <p className="estado-vacio">
            El proveedor seleccionado no tiene facturas disponibles para ajuste.
          </p>
        )}

        <form className="notas-credito__formulario" onSubmit={(evento) => void guardar(evento)}>
          <div className="notas-credito__campos">
            <label className="campo">
              Proveedor <span aria-hidden="true">*</span>
              <select
                required
                value={idProveedor}
                onChange={(evento) => {
                  setIdProveedor(evento.target.value);
                  setIdFactura('');
                  setIdDevolucion('');
                }}
              >
                <option value="">Selecciona un proveedor</option>
                {compras.proveedores.map((proveedor) => (
                  <option
                    key={proveedor.idProveedor}
                    value={proveedor.idProveedor}
                  >
                    {proveedor.razonSocial} · {proveedor.nitRuc}
                  </option>
                ))}
              </select>
            </label>

            <label className="campo">
              Factura de compra <span aria-hidden="true">*</span>
              <select
                required
                value={idFactura}
                onChange={(evento) => {
                  setIdFactura(evento.target.value);
                  setIdDevolucion('');
                }}
                disabled={!idProveedor || facturas.length === 0}
              >
                <option value="">Selecciona una factura</option>
                {facturas.map((item) => (
                  <option key={item.idFactura} value={item.idFactura}>
                    {item.numeroFactura} · {item.estado} · {moneda(item.total)}
                  </option>
                ))}
              </select>
            </label>

            <label className="campo">
              Número de nota <span aria-hidden="true">*</span>
              <input
                required
                value={numeroNota}
                onChange={(evento) => setNumeroNota(evento.target.value)}
                autoComplete="off"
              />
            </label>

            <label className="campo">
              Fecha de emisión <span aria-hidden="true">*</span>
              <input
                required
                type="date"
                max={fechaHoy()}
                value={fechaEmision}
                onChange={(evento) => setFechaEmision(evento.target.value)}
              />
            </label>

            <label className="campo">
              Importe (Bs) <span aria-hidden="true">*</span>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={importe}
                onChange={(evento) => setImporte(evento.target.value)}
              />
            </label>

            <label className="campo">
              Devolución relacionada <span className="texto-secundario">(opcional)</span>
              <select
                value={idDevolucion}
                onChange={(evento) => setIdDevolucion(evento.target.value)}
                disabled={!factura || devoluciones.length === 0}
              >
                <option value="">Sin devolución</option>
                {devoluciones.map((devolucion) => (
                  <option
                    key={devolucion.idDevolucion}
                    value={devolucion.idDevolucion}
                  >
                    {devolucion.idDevolucion} · {devolucion.producto} ·{' '}
                    {devolucion.cantidadDevuelta} devuelta(s)
                  </option>
                ))}
              </select>
            </label>

            <label className="campo notas-credito__motivo">
              Motivo o descripción <span className="texto-secundario">(opcional)</span>
              <textarea
                rows={3}
                value={motivo}
                onChange={(evento) => setMotivo(evento.target.value)}
              />
            </label>
          </div>

          <p className="notas-credito__estado">
            Estado inicial: <strong>Pendiente de aplicación</strong>
          </p>
          {error && (
            <p className="alerta alerta--error" role="alert">
              {error}
            </p>
          )}
          <div className="acciones">
            <button type="submit" disabled={guardando}>{guardando ? 'Registrando…' : 'Registrar nota de crédito'}</button>
          </div>
        </form>
      </section>

      <section className="tarjeta">
        <h2>Notas de crédito registradas</h2>
        {notasOrdenadas.length === 0 ? (
          <p className="estado-vacio">
            Todavía no se registraron notas de crédito.
          </p>
        ) : (
          <div className="tabla-contenedor">
            <table>
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>Número</th>
                  <th>Factura</th>
                  <th>Devolución</th>
                  <th>Fecha</th>
                  <th>Importe</th>
                  <th>Motivo</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {notasOrdenadas.map((nota) => {
                  const proveedor = compras.proveedores.find(
                    (item) => item.idProveedor === nota.idProveedor,
                  );
                  const facturaRegistrada = compras.facturas.find(
                    (item) => item.idFactura === nota.idFactura,
                  );
                  return (
                    <tr key={nota.idNotaCredito}>
                      <td>{proveedor?.razonSocial ?? `Proveedor #${nota.idProveedor}`}</td>
                      <td>{nota.numeroNota}</td>
                      <td>
                        {facturaRegistrada?.numeroFactura ??
                          `Factura #${nota.idFactura}`}
                      </td>
                      <td>{nota.idDevolucion ?? '—'}</td>
                      <td>{formatearFecha(nota.fechaEmision)}</td>
                      <td>{moneda(nota.importe)}</td>
                      <td>{nota.motivo ?? '—'}</td>
                      <td>{nota.estado}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
