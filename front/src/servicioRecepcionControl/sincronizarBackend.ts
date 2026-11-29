import { actualizarCompras } from "../requisicionesCotizaciones/almacenCompras";
import type { OrdenCompra, DetalleOrdenCompra } from "../servicioOrdenesCompra/tipos";
import type { RecepcionRegistrada, DetalleRecepcion, EstadoRecepcion } from "./tiposRecepcion";

const API_ORDENES = "http://localhost:8083/api";
const API_RECEPCION = "http://localhost:8084/api";

type ObjetoDesconocido = Record<string, unknown>;

function esObjeto(valor: unknown): valor is ObjetoDesconocido {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function mapearEstadoOrden(estadoBack: string): string {
  const e = estadoBack.toUpperCase();
  if (e === "ACEPTADA_PROVEEDOR" || e === "CONFIRMADA") return "Confirmada";
  if (e === "ENVIADA") return "Enviada";
  if (e === "BORRADOR") return "Borrador";
  if (e === "ANULADA") return "Anulada";
  if (e === "CERRADA") return "Cerrada";
  return estadoBack || "Borrador";
}

function mapearEstadoRecepcion(estadoBack: string): EstadoRecepcion {
  const e = estadoBack.toUpperCase();
  if (e.includes("VALIDADA") || e.includes("AUTORIZADA")) return "Validada";
  if (e.includes("INSPECCION")) return "En inspección";
  return "Pendiente de inspección";
}

export async function sincronizarDatosDesdeBackend(): Promise<void> {
  try {
    // 1. Traer órdenes desde 8083
    const resOrdenes = await fetch(`${API_ORDENES}/ordenes-compra/buscar?size=100`);
    const ordenesMapeadas: OrdenCompra[] = [];

    if (resOrdenes.ok) {
      const pagina: unknown = await resOrdenes.json();
      const listaResumen: unknown[] = Array.isArray(pagina)
        ? pagina
        : esObjeto(pagina) && Array.isArray(pagina.content)
          ? pagina.content
          : [];

      for (const item of listaResumen) {
        if (!esObjeto(item)) continue;
        const idOrden = Number(item.idOrden ?? item.id ?? 0);
        if (!idOrden) continue;

        let detalleJson: ObjetoDesconocido = item;
        try {
          const resDet = await fetch(`${API_ORDENES}/ordenes-compra/${idOrden}`);
          if (resDet.ok) {
            const parsed: unknown = await resDet.json();
            if (esObjeto(parsed)) detalleJson = parsed;
          }
        } catch {
          // Si falla el detalle individual, usa el resumen
        }

        const rawDetalles: unknown[] = Array.isArray(detalleJson.detalles)
          ? detalleJson.detalles
          : Array.isArray(detalleJson.items)
            ? detalleJson.items
            : [];

        const detalles: DetalleOrdenCompra[] = rawDetalles
          .filter(esObjeto)
          .map((d, idx) => {
            const prodObj = esObjeto(d.producto) ? d.producto : {};
            const productoId = Number(d.productoId ?? prodObj.idProducto ?? 100 + idx);
            const cantidad = Number(d.cantidad ?? 0);
            const precio = Number(d.precio ?? d.precioUnitario ?? 0);

            return {
              idDetalle: Number(d.idDetalle ?? d.id ?? idx + 1),
              producto: {
                idProducto: productoId,
                descripcion: String(
                  d.descripcionProducto ?? prodObj.descripcion ?? `Producto #${productoId}`,
                ),
              },
              cantidad,
              precio,
              subtotal: Number(d.subtotal ?? cantidad * precio),
            };
          });

        const idOfertaRaw = detalleJson.idOferta ?? item.idOferta;

        ordenesMapeadas.push({
          idOrden,
          idOfertaOrigen: idOfertaRaw !== undefined && idOfertaRaw !== null ? Number(idOfertaRaw) : undefined,
          numero: String(detalleJson.numero ?? item.numero ?? `OC-${idOrden}`),
          fecha: String(detalleJson.fecha ?? item.fecha ?? new Date().toISOString().slice(0, 10)),
          estado: mapearEstadoOrden(String(detalleJson.estado ?? item.estado ?? "")),
          total: Number(detalleJson.total ?? item.total ?? 0),
          observacion: String(detalleJson.observacion ?? item.observacion ?? ""),
          detalles,
        });
      }
    }

    // 2. Traer recepciones desde 8084
    const resRec = await fetch(`${API_RECEPCION}/recepciones/buscar`);
    const recepcionesMapeadas: RecepcionRegistrada[] = [];

    if (resRec.ok) {
      const listaRec: unknown = await resRec.json();
      const recepcionesArray = Array.isArray(listaRec) ? listaRec : [];

      for (const r of recepcionesArray) {
        if (!esObjeto(r)) continue;
        const idRecepcion = Number(r.idRecepcion ?? r.id ?? 0);
        if (!idRecepcion) continue;

        let detRecJson: ObjetoDesconocido = r;
        try {
          const resRecDet = await fetch(`${API_RECEPCION}/recepciones/${idRecepcion}/detalle`);
          if (resRecDet.ok) {
            const parsed: unknown = await resRecDet.json();
            if (esObjeto(parsed)) detRecJson = parsed;
          }
        } catch {
          // Usa el resumen si no responde el detalle
        }

        const rawLineas: unknown[] = Array.isArray(detRecJson.detalles)
          ? detRecJson.detalles
          : Array.isArray(detRecJson.items)
            ? detRecJson.items
            : [];

        const detalles: DetalleRecepcion[] = rawLineas
          .filter(esObjeto)
          .map((l, idx) => ({
            idDetalleOrden: Number(l.idDetalleOrden ?? l.idDetalle ?? l.id ?? idx + 1),
            cantidadRecibida: Number(l.cantidadRecibida ?? l.cantidad ?? 0),
          }));

        recepcionesMapeadas.push({
          idRecepcion,
          idOrden: Number(detRecJson.idOrden ?? r.idOrden ?? 1),
          fecha: String(detRecJson.fecha ?? r.fecha ?? new Date().toISOString().slice(0, 10)),
          documento: String(detRecJson.documento ?? detRecJson.guiaRemision ?? `REC-${idRecepcion}`),
          estado: mapearEstadoRecepcion(String(detRecJson.estado ?? r.estado ?? "")),
          detalles,
        });
      }
    }

    // 3. Actualizar el estado del frontend con lo real de PostgreSQL
    actualizarCompras(actual => ({
      ...actual,
      ordenes: ordenesMapeadas.length > 0 ? ordenesMapeadas : actual.ordenes,
      recepcionesRegistradas:
        recepcionesMapeadas.length > 0 ? recepcionesMapeadas : actual.recepcionesRegistradas,
    }));
  } catch (err) {
    console.warn("Error sincronizando datos reales desde el backend:", err);
  }
}