import {
  actualizarCompras,
  siguienteId,
  type EstadoCompartido,
} from '../../../estado/almacenCompras';
import { fechaHoy } from '../../../utilidades/fechas';
import type {
  DatosRegistroNotaCredito,
  Factura,
  NotaCredito,
} from '../tipos';
import { consultarDevoluciones } from '../../recepcion/servicios/servicioDevoluciones';
import { proveedorDeOrden } from './facturas';

const ESTADOS_FACTURA_AJUSTABLES: Factura['estado'][] = [
  'Registrada',
  'Validada',
  'Con inconsistencias',
  'Enviada a pagos',
];

export function normalizarNumeroNota(numero: string): string {
  return numero.trim().toLocaleUpperCase('es-BO');
}

export function buscarNotaCreditoDuplicada(
  notas: readonly NotaCredito[],
  idProveedor: number,
  numeroNota: string,
): NotaCredito | undefined {
  const numeroNormalizado = normalizarNumeroNota(numeroNota);
  if (!numeroNormalizado) return undefined;

  return notas.find(
    (nota) =>
      nota.idProveedor === idProveedor &&
      normalizarNumeroNota(nota.numeroNota) === numeroNormalizado,
  );
}

export function facturasAjustables(
  compras: EstadoCompartido,
  idProveedor?: number,
): Factura[] {
  return compras.facturas.filter((factura) => {
    if (
      !ESTADOS_FACTURA_AJUSTABLES.includes(factura.estado) ||
      (idProveedor !== undefined && factura.idProveedor !== idProveedor) ||
      !compras.proveedores.some(
        (proveedor) => proveedor.idProveedor === factura.idProveedor,
      )
    ) {
      return false;
    }

    const orden = compras.ordenes.find(
      (item) => item.idOrden === factura.idOrden,
    );
    return Boolean(
      orden &&
        proveedorDeOrden(compras, orden)?.idProveedor === factura.idProveedor,
    );
  });
}

export function devolucionesDeFactura(
  compras: EstadoCompartido,
  factura: Factura,
) {
  return consultarDevoluciones(compras).filter(
    (devolucion) => devolucion.idOrden === factura.idOrden,
  );
}

function validarFechaEmision(fecha: string): void {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (!partes) {
    throw new Error('Ingresa una fecha de emisión válida.');
  }

  const [anio, mes, dia] = partes.slice(1).map(Number);
  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fechaUtc.getUTCFullYear() !== anio ||
    fechaUtc.getUTCMonth() !== mes - 1 ||
    fechaUtc.getUTCDate() !== dia ||
    fecha > fechaHoy()
  ) {
    throw new Error('La fecha de emisión debe ser válida y no puede ser futura.');
  }
}

export function crearNotaCredito(
  compras: EstadoCompartido,
  datos: DatosRegistroNotaCredito,
): NotaCredito {
  const numeroNota = datos.numeroNota.trim();
  if (!numeroNota) {
    throw new Error('Ingresa el número de la nota de crédito.');
  }

  if (!Number.isSafeInteger(datos.idProveedor) || datos.idProveedor <= 0) {
    throw new Error('Selecciona un proveedor válido.');
  }
  const proveedor = compras.proveedores.find(
    (item) => item.idProveedor === datos.idProveedor,
  );
  if (!proveedor) {
    throw new Error('El proveedor seleccionado ya no está disponible.');
  }

  if (!Number.isSafeInteger(datos.idFactura) || datos.idFactura <= 0) {
    throw new Error('Selecciona una factura de compra válida.');
  }
  const factura = facturasAjustables(compras, proveedor.idProveedor).find(
    (item) => item.idFactura === datos.idFactura,
  );
  if (!factura) {
    throw new Error(
      'La factura no existe, no pertenece al proveedor o no está disponible para ajuste.',
    );
  }

  validarFechaEmision(datos.fechaEmision);

  const importe = Number(datos.importe);
  if (
    !Number.isFinite(importe) ||
    importe <= 0 ||
    !Number.isSafeInteger(Math.round(importe * 100)) ||
    Math.abs(importe - Math.round(importe * 100) / 100) > 1e-8
  ) {
    throw new Error('El importe debe ser positivo y tener hasta dos decimales.');
  }

  let idDevolucion: string | undefined;
  if (datos.idDevolucion?.trim()) {
    idDevolucion = datos.idDevolucion.trim();
    const devolucion = devolucionesDeFactura(compras, factura).find(
      (item) => item.idDevolucion === idDevolucion,
    );
    if (!devolucion) {
      throw new Error(
        'La devolución seleccionada no existe o no corresponde a la factura.',
      );
    }
  }

  const duplicada = buscarNotaCreditoDuplicada(
    compras.notasCredito,
    proveedor.idProveedor,
    numeroNota,
  );
  if (duplicada) {
    throw new Error(
      `La nota ${duplicada.numeroNota} ya está registrada para este proveedor.`,
    );
  }

  const motivo = datos.motivo?.trim();
  return {
    idNotaCredito: siguienteId(
      compras.notasCredito.map((nota) => nota.idNotaCredito),
    ),
    numeroNota,
    idProveedor: proveedor.idProveedor,
    idFactura: factura.idFactura,
    ...(idDevolucion ? { idDevolucion } : {}),
    fechaEmision: datos.fechaEmision,
    importe: Math.round(importe * 100) / 100,
    ...(motivo ? { motivo } : {}),
    estado: 'Pendiente de aplicación',
    fechaRegistro: new Date().toISOString(),
  };
}

export function registrarNotaCredito(
  datos: DatosRegistroNotaCredito,
): NotaCredito {
  let registrada: NotaCredito | undefined;
  actualizarCompras((actual) => {
    registrada = crearNotaCredito(actual, datos);
    return {
      ...actual,
      notasCredito: [...actual.notasCredito, registrada],
      mensaje: `Nota de crédito ${registrada.numeroNota} registrada pendiente de aplicación.`,
      tipoMensaje: 'exito',
    };
  });

  if (!registrada) {
    throw new Error('No se pudo registrar la nota de crédito.');
  }
  return registrada;
}
