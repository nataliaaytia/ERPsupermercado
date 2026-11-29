import type { EstadoCompartido } from '../../../estado/almacenCompras';
import { calcularSaldosEntrega } from '../../ordenesCompra/servicios/utilidadesSeguimientoEntregas';
import { calcularDemoras } from '../../ordenesCompra/servicios/calcularDemoras';

export interface Periodo {
  desde: string;
  hasta: string;
}

type Fuentes = Pick<EstadoCompartido, 'ordenes' | 'ofertas' | 'solicitudes' | 'recepcionesValidadas' | 'proveedores'>;

export function periodoValido(periodo: Periodo, hoy: string): boolean {
  const valida = (valor: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return false;
    const fecha = new Date(`${valor}T00:00:00Z`);
    return Number.isFinite(fecha.getTime()) && fecha.toISOString().slice(0, 10) === valor;
  };
  return valida(periodo.desde) && valida(periodo.hasta) && periodo.desde <= periodo.hasta && periodo.hasta <= hoy;
}

function porcentaje(numerador: number, denominador: number): number | null {
  return denominador > 0 ? Math.round(numerador / denominador * 1000) / 10 : null;
}

/** Consulta de las fuentes disponibles hoy, agrupadas por fechas del periodo. */
export function calcularIndicadoresAbastecimiento(fuentes: Fuentes, periodo: Periodo, hoy: string) {
  if (!periodoValido(periodo, hoy)) throw new Error('Selecciona un periodo válido hasta la fecha de hoy.');
  const enPeriodo = (fecha: string) => {
    const dia = fecha.slice(0, 10);
    return dia >= periodo.desde && dia <= periodo.hasta;
  };
  const proveedorOrden = (idOrden: number) => {
    const orden = fuentes.ordenes.find(item => item.idOrden === idOrden);
    if (!orden) return 'Proveedor no identificado';
    const proveedor = fuentes.proveedores.find(item => item.idProveedor === orden.proveedorId);
    const oferta = fuentes.ofertas.find(item => item.idOferta === orden.idOfertaOrigen);
    return proveedor?.razonSocial ?? oferta?.proveedor.razonSocial ?? 'Proveedor no identificado';
  };

  // KPI-01: todas las líneas deben estar cubiertas por recepción validada.
  const entregas = fuentes.ordenes
    .filter(orden => ['Confirmada', 'Cerrada'].includes(orden.estado) && enPeriodo(orden.fecha) && orden.detalles.length > 0)
    .map(orden => {
      const saldos = calcularSaldosEntrega(orden, fuentes.recepcionesValidadas);
      const completas = saldos.filter(linea => linea.pendientes === 0).length;
      return {
        idOrden: orden.idOrden,
        numero: orden.numero,
        fecha: orden.fecha,
        proveedor: proveedorOrden(orden.idOrden),
        completas,
        totalLineas: saldos.length,
        conforme: completas === saldos.length,
        saldos,
      };
    });
  const entregasCompletas = entregas.filter(item => item.conforme).length;

  // KPI-02: una solicitud cerrada tiene competencia si recibió ofertas de al menos dos proveedores distintos.
  const competencia = fuentes.solicitudes
    .filter(solicitud => solicitud.estado === 'Cerrada' && enPeriodo(solicitud.fecha))
    .map(solicitud => {
      const proveedores = new Map<number, string>();
      for (const oferta of fuentes.ofertas) {
        if (oferta.solicitud === solicitud.idSolicitud) {
          proveedores.set(oferta.proveedor.idProveedor, oferta.proveedor.razonSocial);
        }
      }
      return {
        idSolicitud: solicitud.idSolicitud,
        fecha: solicitud.fecha,
        proveedores: [...proveedores.values()],
        cantidad: proveedores.size,
        conforme: proveedores.size >= 2,
      };
    });
  const conCompetencia = competencia.filter(item => item.conforme).length;

  // KPI-03: misma asignación de recepciones a compromisos que usa Órdenes de compra.
  // Se cuentan vencimientos del periodo que continúan pendientes a la fecha de consulta.
  const compromisos = fuentes.ordenes
    .filter(orden => orden.estado === 'Confirmada')
    .flatMap(orden => orden.detalles.flatMap(linea => (linea.compromisos ?? [])
      .filter(compromiso => !['anulado', 'cancelado', 'anulada', 'cancelada'].includes(compromiso.estado.trim().toLowerCase()) && enPeriodo(compromiso.fechaEntrega))));
  const vencidos = calcularDemoras(fuentes.ordenes, fuentes.ofertas, fuentes.recepcionesValidadas, hoy)
    .filter(item => enPeriodo(item.fechaEntrega))
    .map(item => ({ ...item, proveedor: proveedorOrden(item.idOrden) }));

  return {
    entregas: { filas: entregas, completas: entregasCompletas, total: entregas.length, valor: porcentaje(entregasCompletas, entregas.length) },
    competencia: { filas: competencia, conCompetencia, total: competencia.length, valor: porcentaje(conCompetencia, competencia.length) },
    vencidos: { filas: vencidos, totalCompromisos: compromisos.length, valor: compromisos.length ? vencidos.length : null },
  };
}
