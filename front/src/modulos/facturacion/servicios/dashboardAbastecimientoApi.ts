/**
 * SCRUM-667 · Dashboard de gestión y abastecimiento, calculado por el servidor
 * de Facturación (KPI-01 entregas completas, KPI-02 competencia de cotizaciones,
 * KPI-03 compromisos vencidos).
 */
import type { EstadoCompartido } from '../../../estado/almacenCompras';
import { http } from '../../../servicios/api/clienteHttp';
import { configuracionApi } from '../../../servicios/api/configuracion';
import { mensajeDeError } from './facturasApi';

interface CompromisoApi {
  idCompromiso: number;
  idOrden: number;
  idDetalleOrden: number;
  fechaPactada: string;
  comprometida: number;
  aceptada: number;
  saldo: number;
}

interface SolicitudApi {
  idSolicitud: number;
  fechaCierre: string;
  proveedoresValidos: number[];
}

interface IndicadorApi<T> {
  valor: number | null;
  numerador: number;
  denominador: number | null;
  detalle: T[];
}

interface DashboardApi {
  actualizadoEn: string;
  entregas: IndicadorApi<CompromisoApi> | null;
  competencia: IndicadorApi<SolicitudApi> | null;
  vencidos: IndicadorApi<CompromisoApi> | null;
  errores: Record<string, string>;
  solicitudesSinFechaCierre: number[];
}

export interface FilaCompromiso {
  idCompromiso: number;
  numeroOrden: string;
  proveedor: string;
  producto: string;
  fechaPactada: string;
  comprometida: number;
  aceptada: number;
  saldo: number;
}

export interface FilaSolicitud {
  idSolicitud: number;
  fechaCierre: string;
  proveedores: string[];
  cantidad: number;
  conforme: boolean;
}

export interface IndicadoresAbastecimiento {
  actualizadoEn: string;
  entregas: { valor: number | null; completas: number; total: number; filas: FilaCompromiso[] } | null;
  competencia: { valor: number | null; conCompetencia: number; total: number; filas: FilaSolicitud[] } | null;
  vencidos: { valor: number | null; filas: FilaCompromiso[] } | null;
  /** Avisos del servidor cuando un indicador no se pudo calcular. */
  avisos: string[];
}

export async function consultarIndicadoresAbastecimiento(
  compras: EstadoCompartido,
  periodo: { desde: string; hasta: string },
): Promise<IndicadoresAbastecimiento> {
  const parametros = new URLSearchParams({ desde: periodo.desde, hasta: periodo.hasta, corte: periodo.hasta });
  let respuesta: DashboardApi;
  try {
    respuesta = await http.get<DashboardApi>(
      `${configuracionApi.facturacion}/api/dashboard/abastecimiento?${parametros.toString()}`,
    );
  } catch (fallo) {
    throw new Error(mensajeDeError(fallo, 'No se pudieron consultar los indicadores.'), { cause: fallo });
  }

  const nombreProveedor = (id: number | undefined) =>
    compras.proveedores.find((item) => item.idProveedor === id)?.razonSocial ?? 'Proveedor no identificado';

  const aFila = (compromiso: CompromisoApi): FilaCompromiso => {
    const orden = compras.ordenes.find((item) => item.idOrden === compromiso.idOrden);
    const oferta = compras.ofertas.find((item) => item.idOferta === orden?.idOfertaOrigen);
    return {
      idCompromiso: compromiso.idCompromiso,
      numeroOrden: orden?.numero ?? `Orden #${compromiso.idOrden}`,
      proveedor: orden?.proveedorId ? nombreProveedor(orden.proveedorId) : (oferta?.proveedor.razonSocial ?? 'Proveedor no identificado'),
      producto:
        orden?.detalles.find((linea) => linea.idDetalle === compromiso.idDetalleOrden)?.producto.descripcion ??
        `Línea ${compromiso.idDetalleOrden}`,
      fechaPactada: compromiso.fechaPactada,
      comprometida: compromiso.comprometida,
      aceptada: compromiso.aceptada,
      saldo: compromiso.saldo,
    };
  };

  const { entregas, competencia, vencidos } = respuesta;
  return {
    actualizadoEn: respuesta.actualizadoEn,
    entregas: entregas && {
      valor: entregas.valor,
      completas: entregas.numerador,
      total: entregas.denominador ?? 0,
      filas: entregas.detalle.map(aFila),
    },
    competencia: competencia && {
      valor: competencia.valor,
      conCompetencia: competencia.numerador,
      total: competencia.denominador ?? 0,
      filas: competencia.detalle.map((solicitud) => ({
        idSolicitud: solicitud.idSolicitud,
        fechaCierre: solicitud.fechaCierre,
        proveedores: solicitud.proveedoresValidos.map(nombreProveedor),
        cantidad: solicitud.proveedoresValidos.length,
        conforme: solicitud.proveedoresValidos.length >= 2,
      })),
    },
    vencidos: vencidos && { valor: vencidos.valor, filas: vencidos.detalle.map(aFila) },
    avisos: Object.values(respuesta.errores ?? {}),
  };
}
