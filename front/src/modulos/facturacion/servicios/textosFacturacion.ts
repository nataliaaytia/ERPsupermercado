/**
 * Textos para mostrar en pantalla los códigos que devuelve el servidor de
 * Facturación (estados, condiciones de pago, tipos de vencimiento).
 */
import { catalogos } from '../../../config/catalogos';
import type { EstadoCompartido } from '../../../estado/almacenCompras';

const ESTADOS: Record<string, string> = {
  BORRADOR: 'Borrador',
  REGISTRADA: 'Remitida a matching',
  VALIDADA: 'Validada',
  APROBADA: 'Aprobada',
  AJUSTADA_PARCIAL: 'Con ajuste parcial',
  SALDADA: 'Saldada',
  ANULADA: 'Anulada',
  RECHAZADA: 'Rechazada',
  ENVIADA_FACTURACION: 'Enviada a Facturación',
  ACEPTADA_FACTURACION: 'Aceptada por Facturación',
  RECHAZADA_FACTURACION: 'Rechazada por Facturación',
  PENDIENTE: 'Pendiente de validación',
  APLICADA: 'Aplicada',
  CALCULADA: 'Calculada',
  AUTORIZADA_MANUAL: 'Fecha manual autorizada',
  PERSONALIZADA: 'Personalizada',
};

/** "AJUSTADA_PARCIAL" → "Con ajuste parcial" (si no se conoce, se humaniza). */
export function textoEstado(codigo: string | null | undefined): string {
  if (!codigo) return '—';
  const clave = codigo.trim().toUpperCase();
  if (ESTADOS[clave]) return ESTADOS[clave];
  const texto = clave.replace(/_/g, ' ').toLocaleLowerCase('es-BO');
  return texto.charAt(0).toLocaleUpperCase('es-BO') + texto.slice(1);
}

/** "CREDITO_30" → "Crédito 30 días". */
export function textoCondicionPago(codigo: string | null | undefined): string {
  if (!codigo) return '—';
  const condicion = catalogos.condicionesPagoFactura.find((item) => item.codigo === codigo.trim().toUpperCase());
  return condicion?.nombre ?? textoEstado(codigo);
}

/** Reemplaza dentro de un mensaje del servidor los códigos conocidos por su texto. */
export function limpiarMensaje(mensaje: string): string {
  return mensaje.replace(/\b[A-Z]+(?:_[A-Z0-9]+)+\b|\b(?:CALCULADA|PERSONALIZADA|CONTADO)\b/g, (codigo) =>
    codigo.startsWith('CREDITO_') || codigo === 'CONTADO' ? textoCondicionPago(codigo) : textoEstado(codigo).toLocaleLowerCase('es-BO'),
  );
}

/** Número visible de la orden (OC-0001) a partir de su id. */
export function numeroOrden(compras: Pick<EstadoCompartido, 'ordenes'>, idOrden: number): string {
  return compras.ordenes.find((orden) => orden.idOrden === idOrden)?.numero ?? `Orden ${idOrden}`;
}
