import { endpoints } from '../../../servicios/api/endpoints';
import { http } from '../../../servicios/api/clienteHttp';
import type {
  DashboardKpi06Api,
  FacturaEvaluadaKpi06Api,
  SemaforoKpi06,
} from '../tipos';
import { rolParaFacturacion } from './rolesFacturacion';

export interface FiltroKpi06 {
  fechaDesde: string;
  fechaHasta: string;
  fechaCorte: string;
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor);
}

function numeroFinito(valor: unknown): valor is number {
  return typeof valor === 'number' && Number.isFinite(valor);
}

function fechaCalendarioValida(valor: string): boolean {
  const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valor);
  if (!partes) return false;
  const [anio, mes, dia] = partes.slice(1).map(Number);
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    fecha.getUTCFullYear() === anio &&
    fecha.getUTCMonth() === mes - 1 &&
    fecha.getUTCDate() === dia
  );
}

function esSemaforo(valor: unknown): valor is SemaforoKpi06 {
  return (
    valor === 'VERDE' ||
    valor === 'AMARILLO' ||
    valor === 'ROJO' ||
    valor === 'SIN_DATOS'
  );
}

function esFacturaEvaluada(
  valor: unknown,
): valor is FacturaEvaluadaKpi06Api {
  if (!registro(valor)) return false;
  return (
    typeof valor.idFactura === 'number' &&
    typeof valor.numeroFactura === 'string' &&
    typeof valor.idOrden === 'number' &&
    typeof valor.idProveedor === 'number' &&
    typeof valor.razonSocialProveedor === 'string' &&
    typeof valor.fechaEmision === 'string' &&
    (numeroFinito(valor.montoTotal) || valor.montoTotal === null) &&
    typeof valor.idValidacionVigente === 'number' &&
    (typeof valor.versionVigente === 'number' ||
      valor.versionVigente === null) &&
    typeof valor.fechaEvaluacionVigente === 'string' &&
    (valor.estadoMatching === 'CONFORME' ||
      valor.estadoMatching === 'OBSERVADA') &&
    typeof valor.conciliadaCorrectamente === 'boolean' &&
    typeof valor.detalleDiferencia === 'string'
  );
}

function esKpi06(valor: unknown): valor is DashboardKpi06Api {
  if (!registro(valor)) return false;
  return (
    valor.codigoKpi === 'KPI-06' &&
    typeof valor.nombreKpi === 'string' &&
    valor.unidadMedida === '%' &&
    (typeof valor.fechaDesde === 'string' || valor.fechaDesde === null) &&
    (typeof valor.fechaHasta === 'string' || valor.fechaHasta === null) &&
    typeof valor.fechaCorte === 'string' &&
    typeof valor.rolConsultante === 'string' &&
    numeroFinito(valor.porcentajeConciliadas) &&
    numeroFinito(valor.metaPorcentaje) &&
    typeof valor.cumpleMeta === 'boolean' &&
    esSemaforo(valor.semaforo) &&
    typeof valor.interpretacion === 'string' &&
    typeof valor.totalFacturasEvaluadas === 'number' &&
    typeof valor.facturasConciliadasCorrectamente === 'number' &&
    typeof valor.facturasConDiferencias === 'number' &&
    typeof valor.evaluacionesHistoricasDescartadasPorVigencia === 'number' &&
    Array.isArray(valor.detalleFacturas) &&
    valor.detalleFacturas.every(esFacturaEvaluada)
  );
}

function validarFactura(
  factura: FacturaEvaluadaKpi06Api,
  filtro: FiltroKpi06,
): void {
  const fechaEvaluacion = Date.parse(factura.fechaEvaluacionVigente);
  const fechaEmisionValida = fechaCalendarioValida(factura.fechaEmision);
  const fechaEvaluacionValida = Number.isFinite(fechaEvaluacion);
  const fechaEvaluacionISO = factura.fechaEvaluacionVigente.slice(0, 10);

  if (
    !Number.isSafeInteger(factura.idFactura) ||
    factura.idFactura <= 0 ||
    !factura.numeroFactura.trim() ||
    !Number.isSafeInteger(factura.idOrden) ||
    factura.idOrden <= 0 ||
    !Number.isSafeInteger(factura.idProveedor) ||
    factura.idProveedor <= 0 ||
    !factura.razonSocialProveedor.trim() ||
    !fechaEmisionValida ||
    (factura.montoTotal !== null &&
      (!numeroFinito(factura.montoTotal) || factura.montoTotal < 0)) ||
    !Number.isSafeInteger(factura.idValidacionVigente) ||
    factura.idValidacionVigente <= 0 ||
    (factura.versionVigente !== null &&
      (!Number.isSafeInteger(factura.versionVigente) ||
        factura.versionVigente < 0)) ||
    !fechaEvaluacionValida ||
    !fechaCalendarioValida(fechaEvaluacionISO) ||
    fechaEvaluacionISO < filtro.fechaDesde ||
    fechaEvaluacionISO > filtro.fechaHasta ||
    fechaEvaluacionISO > filtro.fechaCorte ||
    !factura.detalleDiferencia.trim() ||
    (factura.conciliadaCorrectamente !==
      (factura.estadoMatching === 'CONFORME'))
  ) {
    throw new Error(
      'El detalle del KPI contiene una factura o evaluación inválida o fuera del período/corte.',
    );
  }
}

function validarKpi06(
  valor: unknown,
  filtro: FiltroKpi06,
  rolUsuario: string,
): DashboardKpi06Api {
  if (!esKpi06(valor)) {
    throw new Error('Facturación devolvió un resultado incompleto. Intenta nuevamente.');
  }

  if (
    valor.fechaDesde !== filtro.fechaDesde ||
    valor.fechaHasta !== filtro.fechaHasta ||
    valor.fechaCorte !== filtro.fechaCorte ||
    valor.rolConsultante !== rolParaFacturacion(rolUsuario) ||
    !valor.nombreKpi.trim() ||
    !valor.interpretacion.trim() ||
    !Number.isSafeInteger(valor.totalFacturasEvaluadas) ||
    !Number.isSafeInteger(valor.facturasConciliadasCorrectamente) ||
    !Number.isSafeInteger(valor.facturasConDiferencias) ||
    !Number.isSafeInteger(valor.evaluacionesHistoricasDescartadasPorVigencia) ||
    valor.totalFacturasEvaluadas < 0 ||
    valor.facturasConciliadasCorrectamente < 0 ||
    valor.facturasConDiferencias < 0 ||
    valor.evaluacionesHistoricasDescartadasPorVigencia < 0 ||
    valor.facturasConciliadasCorrectamente +
      valor.facturasConDiferencias !==
      valor.totalFacturasEvaluadas ||
    valor.detalleFacturas.length !== valor.totalFacturasEvaluadas ||
    valor.porcentajeConciliadas < 0 ||
    valor.porcentajeConciliadas > 100 ||
    valor.metaPorcentaje < 0 ||
    valor.metaPorcentaje > 100 ||
    (valor.totalFacturasEvaluadas === 0) !==
      (valor.semaforo === 'SIN_DATOS')
  ) {
    throw new Error(
      'El resultado no coincide con el período consultado. Intenta nuevamente.',
    );
  }

  const idsFacturas = new Set<number>();
  const idsEvaluaciones = new Set<number>();
  let conformesEnDetalle = 0;
  for (const factura of valor.detalleFacturas) {
    validarFactura(factura, filtro);
    if (
      idsFacturas.has(factura.idFactura) ||
      idsEvaluaciones.has(factura.idValidacionVigente)
    ) {
      throw new Error(
        'El detalle contiene facturas repetidas. Intenta nuevamente.',
      );
    }
    idsFacturas.add(factura.idFactura);
    idsEvaluaciones.add(factura.idValidacionVigente);
    if (factura.conciliadaCorrectamente) conformesEnDetalle++;
  }

  if (conformesEnDetalle !== valor.facturasConciliadasCorrectamente) {
    throw new Error(
      'El detalle no coincide con el total de facturas conciliadas.',
    );
  }

  return valor;
}

export async function consultarKpi06(
  filtro: FiltroKpi06,
  rolUsuario: string,
): Promise<DashboardKpi06Api> {
  if (
    !fechaCalendarioValida(filtro.fechaDesde) ||
    !fechaCalendarioValida(filtro.fechaHasta) ||
    !fechaCalendarioValida(filtro.fechaCorte) ||
    filtro.fechaDesde > filtro.fechaHasta
  ) {
    throw new Error(
      'Selecciona un período y una fecha de corte válidos.',
    );
  }
  if (!rolUsuario.trim()) {
    throw new Error(
      'No se pudo identificar tu usuario. Vuelve a iniciar sesión.',
    );
  }

  const parametros = new URLSearchParams({
    fechaDesde: filtro.fechaDesde,
    fechaHasta: filtro.fechaHasta,
    fechaCorte: filtro.fechaCorte,
  });
  const respuesta = await http.get<unknown>(
    `${endpoints.facturacion.dashboardKpi06}?${parametros.toString()}`,
    { 'X-Rol-Usuario': rolParaFacturacion(rolUsuario) },
  );
  return validarKpi06(respuesta, filtro, rolUsuario);
}
