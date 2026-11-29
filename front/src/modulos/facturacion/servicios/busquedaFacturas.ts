import type { EstadoFactura, Factura } from '../tipos';

export interface FiltrosFacturas {
  proveedor: string;
  numero: string;
  estado: EstadoFactura | '';
}

export const FILTROS_INICIALES: FiltrosFacturas = {
  proveedor: '',
  numero: '',
  estado: '',
};

export const FACTURAS_POR_PAGINA = 5;

function normalizar(texto: string): string {
  return texto.trim().toLocaleLowerCase('es-BO').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** Filtra únicamente las facturas recibidas por la vista, sin modificar el almacén. */
export function buscarFacturas(facturas: readonly Factura[], filtros: FiltrosFacturas) {
  const proveedor = normalizar(filtros.proveedor);
  const numero = normalizar(filtros.numero);

  return facturas.filter((factura) => {
    const coincideProveedor = normalizar(factura.razonSocialProveedor).includes(proveedor)
      || normalizar(factura.nitProveedor).includes(proveedor);
    const coincideNumero = normalizar(factura.numeroFactura).includes(numero);
    const coincideEstado = !filtros.estado || factura.estado === filtros.estado;
    return coincideProveedor && coincideNumero && coincideEstado;
  }).sort((a, b) => b.idFactura - a.idFactura);
}

export function paginarFacturas(facturas: readonly Factura[], paginaSolicitada: number) {
  const total = facturas.length;
  const paginas = Math.max(1, Math.ceil(total / FACTURAS_POR_PAGINA));
  const pagina = Math.max(1, Math.min(paginas, paginaSolicitada));
  const inicio = (pagina - 1) * FACTURAS_POR_PAGINA;
  const elementos = facturas.slice(inicio, inicio + FACTURAS_POR_PAGINA);

  return { elementos, total, paginas, pagina, desde: total ? inicio + 1 : 0, hasta: inicio + elementos.length };
}
