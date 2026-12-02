import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useCompras } from '../../../estado/useCompras';
import { catalogos } from '../../../config/catalogos';
import { fechaHoy } from '../../../utilidades/fechas';
import { moneda, redondear } from '../../../utilidades/formato';
import type { OrdenCompra } from '../../ordenesCompra/tipos';
import { buscarFacturaDuplicada, calcularImportesLinea, esFacturaEditable, importeOrden, lineasFacturables, ordenesFacturables, proveedorDeOrden, type LineaFacturable } from '../servicios/facturas';
import { cargarFacturasDesdeApi, corregirFacturaApi, FacturaDuplicadaError, registrarFacturaApi } from '../servicios/facturasApi';
import { conciliarConRecepciones } from '../servicios/conciliacionRecepciones';
import ConciliacionRecepciones from '../componentes/ConciliacionRecepciones';
import { analizarDiferenciasPrecio } from '../servicios/diferenciasPrecio';
import DiferenciasPrecio from '../componentes/DiferenciasPrecio';
import { analizarDiferenciasProducto } from '../servicios/diferenciasProductoCantidad';
import DiferenciasProductoCantidad from '../componentes/DiferenciasProductoCantidad';
import { validarImportesFactura } from '../servicios/importesFactura';
import type { DatosRegistroFactura, Factura } from '../tipos';
import './RegistrarFactura.css';
import { ObservacionDevolucion } from '../componentes/DevolucionFactura';

interface LineaFormulario {
  cantidad: string;
  precioUnitario: string;
  descuento: string;
  descuentoManual: boolean;
  impuestoAdicional: string;
}

function descuentoSugerido(linea: LineaFacturable, cantidad: number): string {
  return String(Math.max(0, redondear(cantidad * redondear(linea.precioLista) - importeOrden(linea, cantidad))));
}

function valoresIniciales(linea: LineaFacturable, usarRecepcion: boolean): LineaFormulario {
  const cantidad = usarRecepcion ? linea.cantidadPorFacturar : Math.max(0, linea.cantidadOrdenada - linea.cantidadFacturada);
  return {
    cantidad: cantidad > 0 ? String(cantidad) : '',
    precioUnitario: String(redondear(linea.precioLista)),
    descuento: descuentoSugerido(linea, cantidad),
    descuentoManual: false,
    impuestoAdicional: '0',
  };
}

function FormularioFactura({ orden, factura }: { orden: OrdenCompra; factura?: Factura }) {
  const compras = useCompras();
  const navegar = useNavigate();
  const lineas = lineasFacturables(compras, orden, factura?.idFactura);
  const [versionInicial] = useState(factura?.version ?? 1);
  const proveedor = proveedorDeOrden(compras, orden);
  const [numeroFactura, setNumeroFactura] = useState(factura?.numeroFactura ?? '');
  const campoNumero = useRef<HTMLInputElement>(null);
  const modalDuplicado = useRef<HTMLDialogElement>(null);
  const [totalDeclarado, setTotalDeclarado] = useState(factura?.totalDeclarado === undefined ? '' : String(factura.totalDeclarado));
  const [fechaEmision, setFechaEmision] = useState(factura?.fechaEmision ?? fechaHoy());
  const [condicionPago, setCondicionPago] = useState<string>(factura?.condicionPago ?? catalogos.condicionesPagoFactura[0].codigo);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [valores, setValores] = useState<Record<number, LineaFormulario>>(() => {
    const usarRecepcion = lineas.some((linea) => linea.cantidadPorFacturar > 0);
    return Object.fromEntries(lineas.map((linea) => {
      const inicial = valoresIniciales(linea, usarRecepcion);
      if (!factura) return [linea.idDetalleOrden, inicial];
      const detalle = factura.detalles.find((item) => item.idDetalleOrden === linea.idDetalleOrden);
      return [linea.idDetalleOrden, detalle ? {
        cantidad: String(detalle.cantidad),
        precioUnitario: String(detalle.precioUnitario),
        descuento: String(detalle.descuento ?? 0),
        descuentoManual: true,
        impuestoAdicional: String(detalle.impuestoAdicional ?? 0),
      } : { ...inicial, cantidad: '', descuento: '0' }];
    }));
  });

  const facturaDuplicada = proveedor
    ? buscarFacturaDuplicada(compras, proveedor.idProveedor, numeroFactura, factura?.idFactura)
    : undefined;
  const ordenOriginal = facturaDuplicada
    ? compras.ordenes.find((item) => item.idOrden === facturaDuplicada.idOrden)
    : undefined;

  const mostrarDuplicado = () => {
    if (facturaDuplicada && !modalDuplicado.current?.open) {
      modalDuplicado.current?.showModal();
    }
  };

  const corregirNumero = () => {
    modalDuplicado.current?.close();
    campoNumero.current?.focus();
    campoNumero.current?.select();
  };

  const importes = lineas.map((linea) => {
    const valor = valores[linea.idDetalleOrden];
    const cantidad = Number(valor?.cantidad || 0);
    const calculado = calcularImportesLinea(cantidad, Number(valor?.precioUnitario || 0), Number(valor?.descuento || 0), Number(valor?.impuestoAdicional || 0));
    return { linea, valor, cantidad, calculado, esperado: importeOrden(linea, cantidad) };
  });
  const declarado = totalDeclarado.trim() ? Number(totalDeclarado) : undefined;
  const validacion = validarImportesFactura(importes.filter((item) => item.valor?.cantidad.trim()).map((item) => ({
    descripcion: item.linea.descripcion,
    cantidad: item.cantidad,
    precioUnitario: Number(item.valor.precioUnitario || 0),
    descuento: Number(item.valor.descuento || 0),
    impuestoAdicional: Number(item.valor.impuestoAdicional || 0),
    subtotal: item.calculado?.subtotal ?? 0,
  })), declarado);
  const { bruto: subtotalBruto, descuentos, impuestos, total, diferencia: diferenciaDeclarada } = validacion;
  const esperado = redondear(importes.reduce((suma, item) => suma + item.esperado, 0));
  const diferencia = redondear(total - impuestos - esperado);

  // La conciliación informa al usuario, pero no bloquea el guardado del borrador.
  const conciliacion = conciliarConRecepciones(
    compras,
    orden.idOrden,
    new Map(Object.entries(valores).map(([id, valor]) => [Number(id), Math.max(0, Number(valor.cantidad) || 0)])),
    factura?.idFactura,
  );
  const excedeLoAceptado = conciliacion !== null && !conciliacion.conforme;
  const diferenciasPrecio = analizarDiferenciasPrecio(
    compras,
    orden.idOrden,
    importes.filter((item) => item.calculado !== null).map((item) => ({
      idDetalleOrden: item.linea.idDetalleOrden,
      cantidad: item.cantidad,
      precioUnitario: redondear((item.calculado?.subtotal ?? 0) / item.cantidad),
    })),
  );

  // SCRUM-675: productos ajenos, cantidades no aceptadas y excedentes por línea.
  const diferenciasProducto = analizarDiferenciasProducto(
    compras,
    orden.idOrden,
    importes.map((item) => ({
      idDetalleOrden: item.linea.idDetalleOrden,
      descripcion: item.linea.descripcion,
      cantidad: Number.isFinite(item.cantidad) ? Math.max(0, item.cantidad) : 0,
    })),
    factura?.idFactura,
  );

  const cambiar = (linea: LineaFacturable, campo: 'cantidad' | 'precioUnitario' | 'descuento' | 'impuestoAdicional', valor: string) => {
    setValores((actuales) => {
      const anterior = actuales[linea.idDetalleOrden] ?? valoresIniciales(linea, true);
      const siguiente = { ...anterior, [campo]: valor };
      if (campo === 'descuento') siguiente.descuentoManual = true;
      if (campo === 'cantidad' && !siguiente.descuentoManual) {
        siguiente.descuento = descuentoSugerido(linea, Math.max(0, Number(valor) || 0));
      }
      return { ...actuales, [linea.idDetalleOrden]: siguiente };
    });
  };

  const guardar = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    setError('');
    if (facturaDuplicada) {
      mostrarDuplicado();
      return;
    }
    if (!proveedor || guardando) return;
    setGuardando(true);
    try {
      const datos: DatosRegistroFactura = {
        numeroFactura,
        totalDeclarado,
        idOrden: orden.idOrden,
        fechaEmision,
        condicionPago,
        moneda: 'BOB',
        detalles: Object.entries(valores).map(([id, valor]) => ({ idDetalleOrden: Number(id), cantidad: valor.cantidad, precioUnitario: valor.precioUnitario, descuento: valor.descuento, impuestoAdicional: valor.impuestoAdicional })),
      };
      // SCRUM-663/665: el servidor guarda el borrador o crea la nueva versión.
      if (factura) await corregirFacturaApi(factura.idFactura, versionInicial, datos);
      else await registrarFacturaApi(datos, proveedor.idProveedor);
      navegar('/facturacion/validacion');
    } catch (fallo) {
      if (fallo instanceof FacturaDuplicadaError) {
        // SCRUM-664: el servidor detectó el duplicado; se recargan las facturas para mostrarlo.
        await cargarFacturasDesdeApi().catch(() => undefined);
        setError(`${fallo.message} Número registrado: ${fallo.numeroFacturaExistente}.`);
      } else {
        setError(fallo instanceof Error ? fallo.message : 'No se pudo guardar la factura.');
      }
    } finally {
      setGuardando(false);
    }
  };

  return (
    <form className="tarjeta factura-registro" onSubmit={(evento) => void guardar(evento)}>
      <header className="resumen">
        <h2>Factura de {proveedor?.razonSocial ?? 'proveedor'} · {orden.numero}</h2>
        <span className="etiqueta etiqueta--info">{factura ? `Corrección · Versión ${versionInicial} → ${versionInicial + 1}` : 'Borrador · Versión 1'}</span>
      </header>
      {factura?.devoluciones?.length ? (
        <ObservacionDevolucion
          devolucion={factura.devoluciones[factura.devoluciones.length - 1]}
          titulo="Lo que hay que corregir"
        />
      ) : null}
      <p className="texto-secundario">{factura ? 'Corrige los datos del documento. La versión anterior se conservará al guardar los cambios válidos.' : 'El borrador queda guardado y podrás corregirlo hasta remitirlo a matching.'}</p>
      <div className="factura-registro__campos">
        <label className="campo">
          Número de factura
          <input
            ref={campoNumero}
            value={numeroFactura}
            onChange={(e) => { setNumeroFactura(e.target.value); setError(''); }}
            placeholder="Ej. 50"
            required
            maxLength={20}
            aria-invalid={Boolean(facturaDuplicada)}
            aria-describedby={facturaDuplicada ? 'factura-duplicada' : undefined}
          />
          {facturaDuplicada && (
            <span className="factura-registro__aviso-duplicado" id="factura-duplicada" role="status">
              <AlertCircle size={16} aria-hidden="true" />
              Este número ya está registrado para el proveedor.
            </span>
          )}
        </label>
        <label className="campo">
          NIT del proveedor
          <input value={proveedor?.nitRuc ?? ''} readOnly />
        </label>
        <label className="campo">
          Fecha de emisión
          <input type="date" value={fechaEmision} max={fechaHoy()} onChange={(e) => setFechaEmision(e.target.value)} required />
        </label>
        <label className="campo">
          Condición de pago
          <select value={condicionPago} onChange={(e) => setCondicionPago(e.target.value)}>
            {catalogos.condicionesPagoFactura.map((condicion) => (
              <option key={condicion.codigo} value={condicion.codigo}>{condicion.nombre}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          Moneda
          <input value="Bolivianos (Bs)" readOnly />
        </label>
      </div>

      <section className="factura-registro__seccion" aria-labelledby="detalle-factura">
        <div className="resumen">
          <h3 id="detalle-factura">Detalle de productos</h3>
          <button type="button" className="btn-secundario" onClick={() => {
            const usarRecepcion = lineas.some((linea) => linea.cantidadPorFacturar > 0);
            setValores(Object.fromEntries(lineas.map((linea) => [linea.idDetalleOrden, valoresIniciales(linea, usarRecepcion)])));
          }}>Restablecer valores de la orden</button>
        </div>
        <p className="texto-secundario">Los valores se proponen desde la orden y las recepciones disponibles. Ajusta únicamente lo que figure distinto en la factura del proveedor. Deja vacía la cantidad de productos no incluidos. Registra solo impuestos adicionales que no estén incluidos en el precio; de lo contrario, deja 0.</p>
        <div className="tabla-contenedor factura-registro__tabla">
          <table>
            <thead>
              <tr>
                <th>Producto</th><th>Ordenadas</th><th>Aceptadas</th><th>Ya facturadas</th>
                <th>Precio acordado (neto)</th><th>Cantidad facturada</th><th>Precio factura (Bs)</th>
                <th>Descuento línea (Bs)</th><th>Impuesto adicional (Bs)</th><th>Total línea (Bs)</th>
              </tr>
            </thead>
            <tbody>
              {importes.map(({ linea, valor, calculado, esperado }) => (
                <tr key={linea.idDetalleOrden}>
                  <td>{linea.descripcion}</td>
                  <td>{linea.cantidadOrdenada}</td><td>{linea.cantidadAceptada}</td><td>{linea.cantidadFacturada}</td>
                  <td><strong>{moneda(linea.precioUnitario)}</strong><small>Importe esperado: {moneda(esperado)}</small></td>
                  <td><input type="number" min="1" step="1" aria-label={`Cantidad facturada de ${linea.descripcion}`} value={valor?.cantidad ?? ''} onChange={(e) => cambiar(linea, 'cantidad', e.target.value)} /></td>
                  <td><input type="number" min="0.01" step="0.01" aria-label={`Precio unitario de ${linea.descripcion}`} value={valor?.precioUnitario ?? ''} onChange={(e) => cambiar(linea, 'precioUnitario', e.target.value)} /></td>
                  <td><input type="number" min="0" step="0.01" aria-label={`Descuento de ${linea.descripcion}`} value={valor?.descuento ?? '0'} onChange={(e) => cambiar(linea, 'descuento', e.target.value)} /></td>
                  <td><input type="number" min="0" step="0.01" aria-label={`Impuesto adicional de ${linea.descripcion}`} value={valor?.impuestoAdicional ?? '0'} onChange={(e) => cambiar(linea, 'impuestoAdicional', e.target.value)} /></td>
                  <td><strong>{moneda(calculado?.total ?? 0)}</strong>{valor?.cantidad && !calculado && <small className="factura-registro__error">Revisa los importes</small>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {excedeLoAceptado && (
        <p className="alerta alerta--advertencia" role="status">
          Hay cantidades pendientes de conciliación con las recepciones. Puedes guardar el borrador,
          pero deberá revisarse antes de aprobar la factura.
        </p>
      )}
      {conciliacion && (
        <details className="factura-registro__comparacion">
          <summary>Ver conciliación con recepciones</summary>
          <ConciliacionRecepciones resultado={conciliacion} />
        </details>
      )}
      {diferenciasProducto && diferenciasProducto.lineas.length > 0 && (
        <details className="factura-registro__comparacion" open={!diferenciasProducto.conforme}>
          <summary>Ver diferencias de productos y cantidades</summary>
          <DiferenciasProductoCantidad resultado={diferenciasProducto} />
        </details>
      )}
      {diferenciasPrecio && <details className="factura-registro__comparacion">
        <summary>Ver diferencias de precio unitario (neto)</summary>
        <p className="texto-secundario">La comparación unitaria redondea a dos decimales. Para los importes exactos utiliza el resumen de abajo.</p>
        <DiferenciasPrecio resultado={diferenciasPrecio} />
      </details>}
      <section className="factura-registro__totales" aria-label="Resumen de importes">
        <div>
          <h3>Importe del documento fiscal</h3>
          <label className="campo">
            Total declarado en factura (Bs)
            <input type="number" min="0.01" step="0.01" placeholder="Ej. 697,50" value={totalDeclarado} onChange={(e) => setTotalDeclarado(e.target.value)} />
          </label>
          <p className="texto-secundario">{factura ? 'El total declarado debe coincidir con el calculado para guardar la corrección.' : 'Copia el total del documento. Puedes dejarlo pendiente en el borrador.'}</p>
          <div className={`factura-registro__validacion ${validacion.conforme ? 'factura-registro__validacion--ok' : 'factura-registro__validacion--error'}`} role="status">
            <strong>{validacion.conforme ? 'Importes conformes' : 'Importes pendientes de corrección'}</strong>
            {diferenciaDeclarada !== null && <span>Diferencia declarada − calculada: {moneda(diferenciaDeclarada)}</span>}
            {!validacion.conforme && <ul>{validacion.errores.map((mensaje, i) => <li key={i}>{mensaje}</li>)}</ul>}
            <small>{validacion.conforme ? 'Validación aritmética correcta; todavía no se ejecutó matching.' : 'El borrador no está listo para remitir a matching.'}</small>
          </div>
        </div>
        <dl className="factura-registro__resumen">
          <div><dt>Importe esperado (orden)</dt><dd>{moneda(esperado)}</dd></div>
          <div><dt>Subtotal bruto</dt><dd>{moneda(subtotalBruto)}</dd></div>
          <div><dt>Descuentos</dt><dd>− {moneda(descuentos)}</dd></div>
          <div><dt>Impuestos adicionales</dt><dd>+ {moneda(impuestos)}</dd></div>
          <div><dt>Diferencia frente a la orden (sin impuestos adicionales)</dt><dd className={diferencia === 0 ? '' : 'factura-registro__advertencia'}>{moneda(diferencia)}</dd></div>
          <div className="factura-registro__total"><dt>Total calculado</dt><dd>{moneda(total)}</dd></div>
        </dl>
      </section>
      {error && <p className="alerta alerta--error" role="alert">{error}</p>}
      <div className="acciones">
        <button
          type={facturaDuplicada ? 'button' : 'submit'}
          disabled={!proveedor || guardando}
          onClick={facturaDuplicada ? mostrarDuplicado : undefined}
        >{guardando ? 'Guardando…' : factura ? 'Guardar corrección' : 'Guardar borrador'}</button>
        {factura && <button type="button" className="btn-secundario" onClick={() => navegar('/facturacion/validacion')}>Cancelar</button>}
      </div>
      <dialog
        ref={modalDuplicado}
        className="factura-registro__modal"
        aria-labelledby="duplicado-titulo"
        aria-describedby="duplicado-descripcion"
      >
        {facturaDuplicada && (
          <>
            <header className="factura-registro__modal-encabezado">
              <span className="factura-registro__modal-icono">
                <AlertCircle size={25} aria-hidden="true" />
              </span>
              <div>
                <h2 id="duplicado-titulo">Factura duplicada</h2>
                <p id="duplicado-descripcion">Este documento ya fue registrado. No se guardó una nueva factura.</p>
              </div>
            </header>
            <section className="factura-registro__modal-referencia" aria-label="Referencia original">
              <h3>Factura original</h3>
              <dl>
                <div><dt>Número de factura</dt><dd>{facturaDuplicada.numeroFactura}</dd></div>
                <div><dt>Proveedor</dt><dd>{facturaDuplicada.razonSocialProveedor}</dd></div>
                <div><dt>Orden de compra</dt><dd>{ordenOriginal?.numero ?? `Orden #${facturaDuplicada.idOrden}`}</dd></div>
                <div><dt>Referencia interna</dt><dd>#{facturaDuplicada.idFactura}</dd></div>
                <div><dt>Estado</dt><dd>{facturaDuplicada.estado}</dd></div>
              </dl>
            </section>
            <p className="texto-secundario">Verifica el número de factura o consulta el documento original en Validación y pagos.</p>
            <footer className="factura-registro__modal-acciones">
              <button type="button" onClick={corregirNumero}>Corregir número</button>
            </footer>
          </>
        )}
      </dialog>
    </form>
  );
}

/** Registro de la factura comercial del proveedor para una orden confirmada. */
export default function RegistrarFactura() {
  const compras = useCompras();
  const [idOrden, setIdOrden] = useState('');
  const [parametros] = useSearchParams();
  const navegar = useNavigate();
  const idEdicion = parametros.get('editar');
  // Facturas del servidor: se necesitan para detectar duplicados y saldos por facturar.
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  useEffect(() => {
    let vigente = true;
    cargarFacturasDesdeApi()
      .catch((fallo: unknown) => vigente && setErrorCarga(fallo instanceof Error ? fallo.message : 'No se pudieron consultar las facturas.'))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, []);
  const disponibles = ordenesFacturables(compras);
  const orden = disponibles.find((item) => String(item.idOrden) === idOrden);

  if (cargando) return <p className="estado-vacio">Cargando facturas…</p>;
  if (errorCarga) {
    return <p className="alerta alerta--error" role="alert">{errorCarga}</p>;
  }

  if (idEdicion !== null) {
    const factura = compras.facturas.find((item) => String(item.idFactura) === idEdicion);
    const ordenEdicion = factura && compras.ordenes.find((item) => item.idOrden === factura.idOrden);
    const proveedor = ordenEdicion && proveedorDeOrden(compras, ordenEdicion);
    if (!factura || !esFacturaEditable(factura) || !ordenEdicion || !proveedor || proveedor.idProveedor !== factura.idProveedor
      || factura.detalles.some((linea) => !ordenEdicion.detalles.some((item) => item.idDetalle === linea.idDetalleOrden))) {
      return <div className="tarjeta">
        <p className="estado-vacio">La factura no está disponible para corrección o faltan sus referencias de compra.</p>
        <div className="acciones"><button type="button" className="btn-secundario" onClick={() => navegar('/facturacion/validacion')}>Volver a facturas</button></div>
      </div>;
    }
    return <>
      <label className="campo">Orden de compra<input value={`${ordenEdicion.numero} · ${factura.razonSocialProveedor}`} readOnly /></label>
      <FormularioFactura key={`edicion-${factura.idFactura}`} orden={ordenEdicion} factura={factura} />
    </>;
  }

  if (disponibles.length === 0) {
    return (
      <p className="estado-vacio">
        No hay órdenes confirmadas con proveedor y líneas disponibles. Comprueba los datos de órdenes de compra
        y proveedores. No es necesario validar la recepción para guardar un borrador.
      </p>
    );
  }
  return (
    <>
      <label className="campo">
        Orden de compra
        <select value={idOrden} onChange={(e) => setIdOrden(e.target.value)}>
          <option value="">Selecciona una orden</option>
          {disponibles.map((item) => (
            <option key={item.idOrden} value={item.idOrden}>
              {item.numero} · {proveedorDeOrden(compras, item)?.razonSocial ?? 'Proveedor'} · {item.estado}
            </option>
          ))}
        </select>
      </label>
      {orden && <FormularioFactura key={orden.idOrden} orden={orden} />}
    </>
  );
}
