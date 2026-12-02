/**
 * SCRUM-684 · Registro de notas de crédito en el servidor de Facturación.
 *
 * La nota se registra y se valida en el servidor para que quede lista para
 * aplicarse (SCRUM-683) y aparezca en el historial de ajustes (SCRUM-688).
 */
import { actualizarCompras, obtenerCompras } from '../../../estado/almacenCompras';
import { http } from '../../../servicios/api/clienteHttp';
import { configuracionApi } from '../../../servicios/api/configuracion';
import type { DatosRegistroNotaCredito, NotaCredito } from '../tipos';
import { crearNotaCredito } from './notasCredito';
import { mensajeDeError } from './facturasApi';

const BASE = `${configuracionApi.facturacion}/api/notas-credito`;

interface NotaCreditoApi {
  idNota: number;
  idFactura: number;
  idProveedor?: number | null;
  numero: string;
  fecha: string;
  motivo?: string | null;
  monto: number;
  estado: string;
}

/** Notas aún no aplicadas (las que muestra la lista de registro). */
const ESTADOS_PENDIENTES = ['PENDIENTE', 'VALIDADA'];

function aNota(api: NotaCreditoApi, idProveedor: number): NotaCredito {
  return {
    idNotaCredito: api.idNota,
    numeroNota: api.numero,
    idProveedor: api.idProveedor ?? idProveedor,
    idFactura: api.idFactura,
    fechaEmision: api.fecha,
    importe: Number(api.monto),
    ...(api.motivo ? { motivo: api.motivo } : {}),
    estado: 'Pendiente de aplicación',
    fechaRegistro: api.fecha,
  };
}

/** Trae las notas pendientes de aplicación de las facturas indicadas. */
export async function cargarNotasCredito(facturas: { idFactura: number; idProveedor: number }[]): Promise<NotaCredito[]> {
  const listas = await Promise.all(
    facturas.map(async (factura) => {
      const notas = await http.get<NotaCreditoApi[]>(`${BASE}/factura/${factura.idFactura}`);
      return notas
        .filter((nota) => ESTADOS_PENDIENTES.includes(nota.estado.toUpperCase()))
        .map((nota) => aNota(nota, factura.idProveedor));
    }),
  );
  return listas.flat();
}

/** Registra la nota en el servidor y la deja validada, lista para aplicarse. */
export async function registrarNotaCreditoApi(datos: DatosRegistroNotaCredito): Promise<NotaCredito> {
  // Mismas reglas de la pantalla (proveedor, factura, importe, duplicados).
  const local = crearNotaCredito(obtenerCompras(), datos);
  const idDevolucion = Number(local.idDevolucion);

  let registrada: NotaCreditoApi;
  try {
    registrada = await http.post<NotaCreditoApi>(BASE, {
      idFactura: local.idFactura,
      ...(Number.isSafeInteger(idDevolucion) && idDevolucion > 0 ? { idDevolucion } : {}),
      numero: local.numeroNota,
      fecha: local.fechaEmision,
      motivo: local.motivo ?? 'Ajuste de la factura del proveedor',
      monto: local.importe,
    });
    registrada = await http.patch<NotaCreditoApi>(`${BASE}/${registrada.idNota}/validar`);
  } catch (fallo) {
    throw new Error(mensajeDeError(fallo, 'No se pudo registrar la nota de crédito.'), { cause: fallo });
  }

  const nota = { ...aNota(registrada, local.idProveedor), ...(local.idDevolucion ? { idDevolucion: local.idDevolucion } : {}) };
  actualizarCompras((actual) => ({
    ...actual,
    notasCredito: [...actual.notasCredito.filter((item) => item.idNotaCredito !== nota.idNotaCredito), nota],
    mensaje: `Nota de crédito ${nota.numeroNota} registrada pendiente de aplicación.`,
    tipoMensaje: 'exito',
  }));
  return nota;
}
