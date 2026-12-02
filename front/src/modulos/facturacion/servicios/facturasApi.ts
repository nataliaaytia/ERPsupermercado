/**
 * Conexión de las facturas con ms-facturacion-matching (SCRUM-663 a 672).
 *
 * El backend es la fuente de verdad de los datos de la factura: registro,
 * versiones, detalle, búsqueda y remisión a matching. En el navegador solo se
 * conservan los datos que el backend todavía no maneja (resultado e historial de
 * matching, devoluciones y aprobaciones), asociados al id de la factura del
 * backend.
 */
import { actualizarCompras, obtenerCompras } from '../../../estado/almacenCompras';
import { ErrorApi, http } from '../../../servicios/api/clienteHttp';
import { configuracionApi } from '../../../servicios/api/configuracion';
import { redondear } from '../../../utilidades/formato';
import type { DatosRegistroFactura, DetalleFactura, EstadoFactura, Factura, VersionFactura } from '../tipos';
import { cargarNotasCredito } from './notasCreditoApi';

const BASE = `${configuracionApi.facturacion}/api/facturas`;

export const rutasFacturas = {
  base: BASE,
  buscar: (parametros: URLSearchParams) => `${BASE}?${parametros.toString()}`,
  detalle: (id: number) => `${BASE}/${id}`,
  version: (id: number, version: number) => `${BASE}/${id}/versiones/${version}`,
  validarImportes: `${BASE}/validar-importes`,
  remitir: (id: number) => `${BASE}/${id}/remitir-matching`,
  remision: (id: number, version: number) => `${BASE}/${id}/remisiones-matching/${version}`,
  resultadoMatching: (id: number) => `${BASE}/${id}/resultados-matching`,
  devolver: (id: number) => `${BASE}/${id}/devolver`,
  aprobar: (id: number) => `${BASE}/${id}/aprobar`,
};

/* ---------- Respuestas del backend ---------- */

interface LineaApi {
  idDetalleOrden: number;
  idProducto?: number;
  descripcion?: string | null;
  cantidad: number;
  precioUnitario: number;
  descuento?: number | null;
  impuestoAdicional?: number | null;
  subtotal: number;
}

interface FacturaDetalleApi {
  idFactura: number;
  numeroFactura: string;
  version: number;
  estado: string;
  fechaEmision: string;
  fechaRegistro: string;
  condicionPago: string;
  moneda?: string | null;
  total: number;
  totalDeclarado?: number | null;
  proveedor: { idProveedor: number; nit: string; razonSocial: string };
  orden: { idOrden: number; numero: string };
  detalles: LineaApi[];
}

interface FacturaVersionApi {
  idFactura: number;
  idOrden: number;
  idProveedor: number;
  numeroFactura: string;
  fechaEmision: string;
  fechaRegistro: string;
  condicionPago: string;
  total: number;
  totalDeclarado?: number | null;
  estado: string;
  version: number;
  detalles: LineaApi[];
}

interface ResumenApi {
  idFactura: number;
  numeroFactura: string;
  idOrden: number;
  idProveedor: number;
  razonSocialProveedor: string;
  nitProveedor: string;
  fechaEmision: string;
  estado: string;
  version: number;
  total: number;
}

export interface BusquedaApi {
  pagina: number;
  tamano: number;
  total: number;
  paginas: number;
  elementos: ResumenApi[];
}

interface RemisionApi {
  referencia: string;
  versionFactura: number;
  idOrden: number;
  numeroOrden: string;
  fechaRemision: string;
}

export interface ValidacionImportesApi {
  conforme: boolean;
  bruto: number;
  descuentos: number;
  impuestos: number;
  total: number;
  totalDeclarado?: number | null;
  diferencia?: number | null;
  errores: string[];
}

/* ---------- Errores ---------- */

/** Mensaje claro del backend (responde { error }), sin códigos técnicos. */
export function mensajeDeError(fallo: unknown, porDefecto: string): string {
  if (fallo instanceof ErrorApi) {
    const detalle = fallo.detalle as { error?: unknown } | undefined;
    if (detalle && typeof detalle.error === 'string' && detalle.error.trim()) return detalle.error;
    if (fallo.estado === 0) return 'No se pudo conectar con Facturación. Verifica que el servicio esté encendido.';
    return fallo.message.startsWith('El servidor respondió') ? porDefecto : fallo.message;
  }
  return fallo instanceof Error ? fallo.message : porDefecto;
}

/** Factura duplicada (SCRUM-664): el backend responde 409 con la factura existente. */
export class FacturaDuplicadaError extends Error {
  readonly idFacturaExistente: number;
  readonly numeroFacturaExistente: string;

  constructor(mensaje: string, idFacturaExistente: number, numeroFacturaExistente: string) {
    super(mensaje);
    this.name = 'FacturaDuplicadaError';
    this.idFacturaExistente = idFacturaExistente;
    this.numeroFacturaExistente = numeroFacturaExistente;
  }
}

function traducirError(fallo: unknown, porDefecto: string): Error {
  if (fallo instanceof ErrorApi && fallo.estado === 409) {
    const detalle = fallo.detalle as { codigo?: string; idFacturaExistente?: number; numeroFacturaExistente?: string };
    if (detalle?.codigo === 'FACTURA_DUPLICADA' && typeof detalle.idFacturaExistente === 'number') {
      return new FacturaDuplicadaError(
        mensajeDeError(fallo, 'Ya existe una factura de este proveedor con ese número.'),
        detalle.idFacturaExistente,
        detalle.numeroFacturaExistente ?? '',
      );
    }
  }
  return new Error(mensajeDeError(fallo, porDefecto));
}

/* ---------- Conversión ---------- */

/** Estados del backend → estados que usan las pantallas. */
function aEstadoFront(estado: string): EstadoFactura {
  switch (estado.toUpperCase()) {
    case 'BORRADOR':
      return 'Borrador';
    case 'RECHAZADA':
    case 'RECHAZADA_FACTURACION':
    case 'ANULADA':
      return 'Rechazada';
    case 'VALIDADA':
    case 'APROBADA':
      return 'Validada';
    default:
      return 'Registrada';
  }
}

/** Estados que solo existen en el navegador (matching, devolución, aprobación, pagos). */
const ESTADOS_LOCALES: EstadoFactura[] = ['Validada', 'Con inconsistencias', 'Devuelta para corrección', 'Enviada a pagos'];

function aDetalles(lineas: LineaApi[], descripcion: (idDetalleOrden: number) => string): DetalleFactura[] {
  return lineas.map((linea) => ({
    idDetalleOrden: linea.idDetalleOrden,
    descripcion: linea.descripcion || descripcion(linea.idDetalleOrden),
    cantidad: linea.cantidad,
    precioUnitario: Number(linea.precioUnitario),
    descuento: Number(linea.descuento ?? 0),
    impuestoAdicional: Number(linea.impuestoAdicional ?? 0),
    subtotal: Number(linea.subtotal),
  }));
}

function importes(detalles: DetalleFactura[]) {
  const bruto = redondear(detalles.reduce((suma, linea) => suma + linea.cantidad * linea.precioUnitario, 0));
  const descuentoTotal = redondear(detalles.reduce((suma, linea) => suma + (linea.descuento ?? 0), 0));
  const impuestoTotal = redondear(detalles.reduce((suma, linea) => suma + (linea.impuestoAdicional ?? 0), 0));
  return { subtotalBruto: bruto, descuentoTotal, impuestoTotal };
}

function descripcionDeLinea(idOrden: number) {
  const orden = obtenerCompras().ordenes.find((item) => item.idOrden === idOrden);
  return (idDetalleOrden: number) =>
    orden?.detalles.find((linea) => linea.idDetalle === idDetalleOrden)?.producto.descripcion ?? `Línea ${idDetalleOrden}`;
}

function aVersion(api: FacturaVersionApi, base: Factura): VersionFactura {
  const detalles = aDetalles(api.detalles, descripcionDeLinea(api.idOrden));
  return {
    ...base,
    numeroFactura: api.numeroFactura,
    fechaEmision: api.fechaEmision,
    condicionPago: api.condicionPago,
    version: api.version,
    detalles,
    ...importes(detalles),
    total: Number(api.total),
    totalDeclarado: api.totalDeclarado ?? undefined,
    estado: aEstadoFront(api.estado),
    remisionMatching: undefined,
    resultadoMatching: undefined,
  };
}

/**
 * Une la factura del backend con lo que el navegador guarda de ella.
 * Lo local solo se conserva si es de la misma factura (mismo proveedor y número).
 */
function combinar(api: FacturaDetalleApi, local: Factura | undefined, remision?: RemisionApi): Factura {
  const propia =
    local &&
    local.idProveedor === api.proveedor.idProveedor &&
    local.numeroFactura.toUpperCase() === api.numeroFactura.toUpperCase()
      ? local
      : undefined;
  const detalles = aDetalles(api.detalles, descripcionDeLinea(api.orden.idOrden));
  const estadoServidor = aEstadoFront(api.estado);
  // Tras la remisión, el avance de matching/devolución/aprobación vive en el navegador.
  const devueltaEnEstaVersion = propia?.devoluciones?.some((devolucion) => devolucion.version === api.version);
  const estado =
    estadoServidor === 'Borrador' && devueltaEnEstaVersion
      ? 'Devuelta para corrección'
      : (estadoServidor === 'Registrada' || estadoServidor === 'Validada') &&
          propia &&
          (propia.version ?? 1) === api.version &&
          ESTADOS_LOCALES.includes(propia.estado)
        ? propia.estado
        : estadoServidor;

  return {
    ...(propia ?? {}),
    idFactura: api.idFactura,
    numeroFactura: api.numeroFactura,
    idOrden: api.orden.idOrden,
    idProveedor: api.proveedor.idProveedor,
    razonSocialProveedor: api.proveedor.razonSocial,
    nitProveedor: api.proveedor.nit,
    fechaEmision: api.fechaEmision,
    fechaRegistro: api.fechaRegistro,
    condicionPago: api.condicionPago,
    moneda: 'BOB',
    version: api.version,
    fechaVersion: propia?.fechaVersion,
    historialVersiones: propia?.historialVersiones,
    detalles,
    ...importes(detalles),
    totalDeclarado: api.totalDeclarado ?? undefined,
    total: Number(api.total),
    estado,
    remisionMatching: remision
      ? {
          referencia: remision.referencia,
          version: remision.versionFactura,
          idOrden: remision.idOrden,
          numeroOrden: remision.numeroOrden,
          fecha: remision.fechaRemision,
        }
      : propia?.remisionMatching?.version === api.version
        ? propia.remisionMatching
        : undefined,
  };
}

function guardarEnAlmacen(factura: Factura, mensaje?: string) {
  actualizarCompras((actual) => ({
    ...actual,
    facturas: actual.facturas.some((item) => item.idFactura === factura.idFactura)
      ? actual.facturas.map((item) => (item.idFactura === factura.idFactura ? factura : item))
      : [...actual.facturas, factura],
    ...(mensaje ? { mensaje, tipoMensaje: 'exito' as const } : {}),
  }));
}

/* ---------- Consultas ---------- */

async function consultarRemision(api: FacturaDetalleApi): Promise<RemisionApi | undefined> {
  if (api.estado.toUpperCase() === 'BORRADOR') return undefined;
  try {
    return await http.get<RemisionApi>(rutasFacturas.remision(api.idFactura, api.version));
  } catch {
    return undefined;
  }
}

async function consultarVersiones(api: FacturaDetalleApi, base: Factura): Promise<VersionFactura[]> {
  const anteriores = Array.from({ length: Math.max(0, api.version - 1) }, (_, indice) => indice + 1);
  const versiones = await Promise.all(
    anteriores.map((version) =>
      http.get<FacturaVersionApi>(rutasFacturas.version(api.idFactura, version)).catch(() => undefined),
    ),
  );
  return versiones.filter((item): item is FacturaVersionApi => item !== undefined).map((item) => aVersion(item, base));
}

/** Trae una factura completa (detalle, remisión y versiones) y la guarda en el almacén. */
export async function cargarFactura(idFactura: number, mensaje?: string): Promise<Factura> {
  try {
    const api = await http.get<FacturaDetalleApi>(rutasFacturas.detalle(idFactura));
    const local = obtenerCompras().facturas.find((item) => item.idFactura === idFactura);
    const factura = combinar(api, local, await consultarRemision(api));
    const historialVersiones = await consultarVersiones(api, factura);
    const completa = { ...factura, historialVersiones };
    guardarEnAlmacen(completa, mensaje);
    return completa;
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo consultar la factura.');
  }
}

/** Sincroniza todas las facturas del backend con el almacén del navegador. */
export async function cargarFacturasDesdeApi(): Promise<void> {
  const resumenes: ResumenApi[] = [];
  try {
    for (let pagina = 1; ; pagina += 1) {
      const parametros = new URLSearchParams({ pagina: String(pagina), tamano: '50' });
      const respuesta = await http.get<BusquedaApi>(rutasFacturas.buscar(parametros));
      resumenes.push(...respuesta.elementos);
      if (pagina >= respuesta.paginas || respuesta.elementos.length === 0) break;
    }
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudieron consultar las facturas.');
  }

  const anteriores = obtenerCompras().facturas;
  const facturas = await Promise.all(
    resumenes.map(async (resumen) => {
      const api = await http.get<FacturaDetalleApi>(rutasFacturas.detalle(resumen.idFactura));
      const factura = combinar(
        api,
        anteriores.find((item) => item.idFactura === resumen.idFactura),
        await consultarRemision(api),
      );
      return { ...factura, historialVersiones: await consultarVersiones(api, factura) };
    }),
  ).catch((fallo: unknown) => {
    throw traducirError(fallo, 'No se pudieron consultar las facturas.');
  });

  // Notas de crédito pendientes de aplicación (SCRUM-684).
  const notasCredito = await cargarNotasCredito(facturas).catch(() => undefined);

  // Las facturas que solo existían en este navegador (antes de la conexión) se descartan.
  actualizarCompras((actual) => ({ ...actual, facturas, ...(notasCredito ? { notasCredito } : {}) }));
}

/* ---------- Operaciones ---------- */

function aLineas(datos: DatosRegistroFactura) {
  return datos.detalles
    .filter((linea) => linea.cantidad.trim() !== '' && Number(linea.cantidad) > 0)
    .map((linea) => ({
      idDetalleOrden: linea.idDetalleOrden,
      cantidad: Number(linea.cantidad),
      precioUnitario: Number(linea.precioUnitario),
      descuento: Number(linea.descuento || 0),
      impuestoAdicional: Number(linea.impuestoAdicional || 0),
    }));
}

function totalDeclarado(datos: DatosRegistroFactura): number | undefined {
  const valor = datos.totalDeclarado?.trim();
  return valor ? Number(valor) : undefined;
}

/** SCRUM-663: registra el borrador en el backend. */
export async function registrarFacturaApi(datos: DatosRegistroFactura, idProveedor: number): Promise<Factura> {
  let idFactura: number;
  try {
    const creada = await http.post<{ idFactura: number }>(rutasFacturas.base, {
      idOrden: datos.idOrden,
      idProveedor,
      numeroFactura: datos.numeroFactura.trim(),
      fechaEmision: datos.fechaEmision,
      condicionPago: datos.condicionPago,
      moneda: 'BOB',
      totalDeclarado: totalDeclarado(datos),
      detalles: aLineas(datos),
    });
    idFactura = creada.idFactura;
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo registrar la factura.');
  }
  return cargarFactura(idFactura, `Factura ${datos.numeroFactura.trim()} guardada como borrador.`);
}

/** SCRUM-665: corrige un borrador; el backend crea la nueva versión. */
export async function corregirFacturaApi(
  idFactura: number,
  versionEsperada: number,
  datos: DatosRegistroFactura,
): Promise<Factura> {
  try {
    await http.put(rutasFacturas.detalle(idFactura), {
      versionEsperada,
      numeroFactura: datos.numeroFactura.trim(),
      fechaEmision: datos.fechaEmision,
      condicionPago: datos.condicionPago,
      totalDeclarado: totalDeclarado(datos),
      detalles: aLineas(datos),
    });
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo guardar la corrección.');
  }
  return cargarFactura(idFactura, `Factura ${datos.numeroFactura.trim()} corregida. Versión ${versionEsperada + 1}.`);
}

/** SCRUM-669: el backend recalcula los importes antes de remitir. */
export async function validarImportesApi(factura: Factura): Promise<ValidacionImportesApi> {
  try {
    return await http.post<ValidacionImportesApi>(rutasFacturas.validarImportes, {
      moneda: 'BOB',
      totalDeclarado: factura.totalDeclarado,
      detalles: factura.detalles.map((linea) => ({
        idDetalleOrden: linea.idDetalleOrden,
        cantidad: linea.cantidad,
        precioUnitario: linea.precioUnitario,
        descuento: linea.descuento ?? 0,
        impuestoAdicional: linea.impuestoAdicional ?? 0,
      })),
    });
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudieron validar los importes.');
  }
}

/** SCRUM-672: remite la versión vigente a matching (si ya se remitió, no la duplica). */
export async function remitirFacturaApi(idFactura: number, versionEsperada: number): Promise<Factura> {
  try {
    await http.post(rutasFacturas.remitir(idFactura), { versionEsperada });
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo remitir la factura.');
  }
  const factura = await cargarFactura(idFactura);
  guardarEnAlmacen(
    factura,
    `Factura ${factura.numeroFactura} remitida a matching (versión ${versionEsperada}). Referencia ${factura.remisionMatching?.referencia ?? ''}.`,
  );
  return factura;
}

/** Estados de búsqueda en pantalla → estado del backend. */
const ESTADO_BACKEND: Partial<Record<EstadoFactura, string>> = {
  Borrador: 'BORRADOR',
  Registrada: 'REGISTRADA',
};

/** SCRUM-671: búsqueda por proveedor, número y estado, con paginación del backend. */
export async function buscarFacturasApi(
  filtros: { proveedor: string; numero: string; estado: string },
  pagina: number,
  tamano: number,
): Promise<BusquedaApi> {
  const parametros = new URLSearchParams({ pagina: String(pagina), tamano: String(tamano) });
  if (filtros.proveedor.trim()) parametros.set('proveedor', filtros.proveedor.trim());
  if (filtros.numero.trim()) parametros.set('numero', filtros.numero.trim());
  const estado = ESTADO_BACKEND[filtros.estado as EstadoFactura];
  if (estado) parametros.set('estado', estado);
  try {
    return await http.get<BusquedaApi>(rutasFacturas.buscar(parametros));
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudieron buscar las facturas.');
  }
}

/* ---------- Matching, devolución y aprobación (SCRUM-680, 681, 682) ---------- */

/** SCRUM-682: guarda en el servidor el resultado de un matching (no se duplica). */
export async function registrarResultadoMatchingApi(
  idFactura: number,
  datos: {
    versionFactura: number;
    intento: number;
    conforme: boolean;
    totalOrden: number;
    totalFacturado: number;
    observacion?: string;
    responsable?: string;
  },
): Promise<void> {
  try {
    await http.post(rutasFacturas.resultadoMatching(idFactura), {
      ...datos,
      observacion: datos.observacion?.slice(0, 1000),
    });
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo guardar el resultado del matching.');
  }
}

/** SCRUM-680: el servidor deja la factura editable para su corrección. */
export async function devolverFacturaApi(
  idFactura: number,
  datos: { versionEsperada: number; motivo: string; responsable: string },
): Promise<void> {
  try {
    await http.post(rutasFacturas.devolver(idFactura), datos);
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo devolver la factura.');
  }
}

/** SCRUM-681: el servidor registra la aprobación de la versión conciliada. */
export async function aprobarFacturaApi(
  idFactura: number,
  datos: { versionEsperada: number; motivo?: string; responsable: string },
): Promise<void> {
  try {
    await http.post(rutasFacturas.aprobar(idFactura), datos);
  } catch (fallo) {
    throw traducirError(fallo, 'No se pudo aprobar la factura.');
  }
}
