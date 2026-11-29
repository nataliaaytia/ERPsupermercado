/**
 * Lógica de facturación y validación de tres vías (3-Way Matching):
 * factura comercial vs. orden de compra vs. recepción validada.
 */
import {
  actualizarCompras,
  obtenerCompras,
  siguienteId,
  type EstadoCompartido,
} from '../../../estado/almacenCompras';
import { catalogos } from '../../../config/catalogos';
import { fechaHoy, sumarDias } from '../../../utilidades/fechas';
import { redondear } from '../../../utilidades/formato';
import {
  calcularImportesLinea,
  validarImportesFactura,
} from './importesFactura';
import { historialDe, registrarEvaluacion } from './historialMatching';
import { puedeAprobarse } from './devolucionFactura';
import { aprobacionVigente } from './aprobacionFactura';

export { calcularImportesLinea } from './importesFactura';

import type { OrdenCompra } from '../../ordenesCompra/tipos';
import type {
  DatosRegistroFactura,
  DetalleFactura,
  Factura,
  LineaMatching,
  ResultadoMatching,
} from '../tipos';

/** Los borradores todavía no consumen cantidades aceptadas en recepción. */
const ESTADOS_ACTIVOS: Factura['estado'][] = [
  'Registrada',
  'Validada',
  'Con inconsistencias',
  'Enviada a pagos',
];

export interface LineaFacturable {
  idDetalleOrden: number;
  descripcion: string;
  cantidadOrdenada: number;
  cantidadAceptada: number;
  cantidadFacturada: number;
  cantidadPorFacturar: number;
  precioUnitario: number;
  precioLista: number;
  subtotalOrden: number;
}

/** Importe neto de referencia proporcional a la cantidad de la factura. */
export function importeOrden(
  linea: LineaFacturable,
  cantidad: number,
): number {
  return linea.cantidadOrdenada > 0 &&
    Number.isFinite(cantidad) &&
    cantidad > 0
    ? redondear(
        linea.subtotalOrden * cantidad / linea.cantidadOrdenada,
      )
    : 0;
}

/** Precio neto comparable con la orden, conservando el precio bruto. */
export function precioNetoFacturado(
  detalle: Pick<
    DetalleFactura,
    'cantidad' | 'precioUnitario' | 'subtotal'
  >,
): number {
  return detalle.cantidad > 0
    ? redondear(detalle.subtotal / detalle.cantidad)
    : detalle.precioUnitario;
}

/** Precio unitario efectivo de la orden. */
export function precioUnitarioOrden(
  orden: OrdenCompra,
  idDetalle: number,
): number {
  const linea = orden.detalles.find(
    (detalle) => detalle.idDetalle === idDetalle,
  );

  return linea && linea.cantidad > 0
    ? redondear(linea.subtotal / linea.cantidad)
    : 0;
}

function aceptadasPorLinea(
  compras: EstadoCompartido,
  idOrden: number,
): Map<number, number> {
  const totales = new Map<number, number>();

  for (const recepcion of compras.recepcionesValidadas) {
    if (recepcion.idOrden !== idOrden) continue;

    for (const detalle of recepcion.detalles) {
      totales.set(
        detalle.idDetalleOrden,
        (totales.get(detalle.idDetalleOrden) ?? 0) +
          detalle.cantidadAceptada,
      );
    }
  }

  return totales;
}

function facturadasPorLinea(
  compras: EstadoCompartido,
  idOrden: number,
  excluirFactura?: number,
): Map<number, number> {
  const totales = new Map<number, number>();

  for (const factura of compras.facturas) {
    if (
      factura.idOrden !== idOrden ||
      factura.idFactura === excluirFactura
    ) {
      continue;
    }

    if (!ESTADOS_ACTIVOS.includes(factura.estado)) continue;

    for (const detalle of factura.detalles) {
      totales.set(
        detalle.idDetalleOrden,
        (totales.get(detalle.idDetalleOrden) ?? 0) +
          detalle.cantidad,
      );
    }
  }

  return totales;
}

/** Líneas de una orden con cantidades aceptadas pendientes de facturar. */
export function lineasFacturables(
  compras: EstadoCompartido,
  orden: OrdenCompra,
  excluirFactura?: number,
): LineaFacturable[] {
  const aceptadas = aceptadasPorLinea(compras, orden.idOrden);

  const facturadas = facturadasPorLinea(
    compras,
    orden.idOrden,
    excluirFactura,
  );

  return orden.detalles.map((detalle) => {
    const cantidadAceptada =
      aceptadas.get(detalle.idDetalle) ?? 0;

    const cantidadFacturada =
      facturadas.get(detalle.idDetalle) ?? 0;

    return {
      idDetalleOrden: detalle.idDetalle,
      descripcion: detalle.producto.descripcion,
      cantidadOrdenada: detalle.cantidad,
      cantidadAceptada,
      cantidadFacturada,
      cantidadPorFacturar: Math.max(
        0,
        cantidadAceptada - cantidadFacturada,
      ),
      precioUnitario: precioUnitarioOrden(
        orden,
        detalle.idDetalle,
      ),
      precioLista: detalle.precio,
      subtotalOrden: detalle.subtotal,
    };
  });
}

/** Proveedor de una orden: referencia directa u oferta de origen. */
export function proveedorDeOrden(
  compras: EstadoCompartido,
  orden: OrdenCompra,
) {
  const oferta = compras.ofertas.find(
    (item) => item.idOferta === orden.idOfertaOrigen,
  );

  if (orden.proveedorId && orden.proveedorId > 0) {
    return (
      compras.proveedores.find(
        (item) => item.idProveedor === orden.proveedorId,
      ) ??
      (oferta?.proveedor.idProveedor === orden.proveedorId
        ? oferta.proveedor
        : undefined)
    );
  }

  return oferta?.proveedor;
}

/** SCRUM-663: órdenes disponibles para registrar una factura. */
export function ordenesFacturables(
  compras: EstadoCompartido,
): OrdenCompra[] {
  return compras.ordenes.filter((orden) => {
    if (!proveedorDeOrden(compras, orden)) return false;

    if (orden.estado === 'Confirmada') {
      return orden.detalles.length > 0;
    }

    return (
      orden.estado === 'Cerrada' &&
      lineasFacturables(compras, orden).some(
        (linea) => linea.cantidadPorFacturar > 0,
      )
    );
  });
}

/** Normaliza el número sin alterar su representación original. */
export function normalizarNumeroFactura(numero: string): string {
  return numero.trim().toUpperCase();
}

/** SCRUM-664: búsqueda de documentos duplicados. */
export function buscarFacturaDuplicada(
  compras: Pick<EstadoCompartido, 'facturas'>,
  idProveedor: number,
  numeroFactura: string,
  excluirFactura?: number,
): Factura | undefined {
  const numero = normalizarNumeroFactura(numeroFactura);

  if (!numero) return undefined;

  return compras.facturas.find(
    (factura) =>
      factura.idFactura !== excluirFactura &&
      factura.idProveedor === idProveedor &&
      normalizarNumeroFactura(factura.numeroFactura) === numero,
  );
}

function verificarFacturaDuplicada(
  compras: EstadoCompartido,
  idProveedor: number,
  numero: string,
  excluirFactura?: number,
): void {
  const original = buscarFacturaDuplicada(
    compras,
    idProveedor,
    numero,
    excluirFactura,
  );

  if (!original) return;

  const orden = compras.ordenes.find(
    (item) => item.idOrden === original.idOrden,
  );

  throw new Error(
    `La factura ${original.numeroFactura} de este proveedor ya fue registrada. ` +
      `Referencia #${original.idFactura} · ` +
      `${orden?.numero ?? `Orden #${original.idOrden}`} · ` +
      `${original.estado}.`,
  );
}

export function esFacturaEditable(factura: Factura): boolean {
  return (
    factura.estado === 'Borrador' ||
    factura.estado === 'Devuelta para corrección'
  );
}

export function registrarFactura(
  datos: DatosRegistroFactura,
): Factura {
  return guardarFactura(datos);
}

/** SCRUM-665: corrección de una versión vigente. */
export function corregirFactura(
  idFactura: number,
  versionEsperada: number,
  datos: DatosRegistroFactura,
): Factura {
  return guardarFactura(datos, {
    idFactura,
    versionEsperada,
  });
}

function conservarVersion(factura: Factura) {
  const {
    historialVersiones = [],
    ...versionAnterior
  } = factura;

  return [
    ...historialVersiones,
    {
      ...versionAnterior,
      version: factura.version ?? 1,
      detalles: factura.detalles.map((linea) => ({
        ...linea,
      })),
    },
  ];
}

/** Reglas compartidas entre registro y corrección. */
function guardarFactura(
  datos: DatosRegistroFactura,
  edicion?: {
    idFactura: number;
    versionEsperada: number;
  },
): Factura {
  const compras = obtenerCompras();

  const anterior = edicion
    ? compras.facturas.find(
        (item) => item.idFactura === edicion.idFactura,
      )
    : undefined;

  if (edicion) {
    if (!anterior || !esFacturaEditable(anterior)) {
      throw new Error(
        'La factura no está disponible para corrección.',
      );
    }

    if ((anterior.version ?? 1) !== edicion.versionEsperada) {
      throw new Error(
        'La factura cambió. Abre nuevamente su detalle.',
      );
    }

    if (anterior.idOrden !== datos.idOrden) {
      throw new Error(
        'No se puede cambiar la orden de una factura registrada.',
      );
    }
  }

  const orden = (
    anterior ? compras.ordenes : ordenesFacturables(compras)
  ).find((item) => item.idOrden === datos.idOrden);

  if (!orden) {
    throw new Error(
      'Selecciona una orden de compra confirmada o cerrada con saldo facturable.',
    );
  }

  const proveedor = proveedorDeOrden(compras, orden);

  if (!proveedor) {
    throw new Error('No se encontró el proveedor de la orden.');
  }

  if (anterior && anterior.idProveedor !== proveedor.idProveedor) {
    throw new Error(
      'El proveedor de la orden cambió; no se puede corregir esta factura.',
    );
  }

  const numero = datos.numeroFactura.trim();

  if (
    !/^[A-Za-z0-9-]{1,20}$/.test(numero) ||
    !/[A-Za-z0-9]/.test(numero)
  ) {
    throw new Error(
      'El número de factura debe tener entre 1 y 20 letras, números o guiones.',
    );
  }

  verificarFacturaDuplicada(
    compras,
    proveedor.idProveedor,
    numero,
    anterior?.idFactura,
  );

  if (!datos.fechaEmision || datos.fechaEmision > fechaHoy()) {
    throw new Error(
      'La fecha de emisión es obligatoria y no puede ser posterior a hoy.',
    );
  }

  if (
    !catalogos.condicionesPagoFactura.some(
      (item) => item.codigo === datos.condicionPago,
    )
  ) {
    throw new Error('Selecciona una condición de pago válida.');
  }

  if (datos.moneda !== undefined && datos.moneda !== 'BOB') {
    throw new Error('La moneda admitida es el boliviano.');
  }

  const totalDeclarado = datos.totalDeclarado?.trim()
    ? Number(datos.totalDeclarado)
    : undefined;

  if (
    totalDeclarado !== undefined &&
    (
      !Number.isFinite(totalDeclarado) ||
      totalDeclarado <= 0 ||
      !Number.isSafeInteger(Math.round(totalDeclarado * 100)) ||
      Math.abs(totalDeclarado - redondear(totalDeclarado)) > 1e-8
    )
  ) {
    throw new Error(
      'El total declarado debe ser un importe positivo con hasta dos decimales.',
    );
  }

  const ids = new Set<number>();

  const detalles = datos.detalles
    .filter((detalle) => detalle.cantidad.trim() !== '')
    .map((detalle) => {
      const linea = orden.detalles.find(
        (item) => item.idDetalle === detalle.idDetalleOrden,
      );

      const cantidad = Number(detalle.cantidad);
      const precioUnitario = Number(detalle.precioUnitario);

      if (!linea) {
        throw new Error(
          'Una de las líneas no pertenece a la orden.',
        );
      }

      if (ids.has(linea.idDetalle)) {
        throw new Error('Una línea de la orden está repetida.');
      }

      ids.add(linea.idDetalle);

      if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        throw new Error(
          `Cantidad no válida para ${linea.producto.descripcion}.`,
        );
      }

      const precioRedondeado = redondear(precioUnitario);

      if (
        !Number.isFinite(precioUnitario) ||
        precioRedondeado <= 0
      ) {
        throw new Error(
          `Precio no válido para ${linea.producto.descripcion}.`,
        );
      }

      if (Math.abs(precioUnitario - precioRedondeado) > 1e-8) {
        throw new Error(
          `El precio de ${linea.producto.descripcion} admite hasta dos decimales.`,
        );
      }

      const descuento = Number(
        detalle.descuento?.trim() || '0',
      );

      const impuesto = Number(
        detalle.impuestoAdicional?.trim() || '0',
      );

      const importes = calcularImportesLinea(
        cantidad,
        precioRedondeado,
        descuento,
        impuesto,
      );

      if (!importes) {
        throw new Error(
          `Descuento, impuesto o importe no válido para ${linea.producto.descripcion}.`,
        );
      }

      return {
        idDetalleOrden: linea.idDetalle,
        descripcion: linea.producto.descripcion,
        cantidad,
        precioUnitario: precioRedondeado,
        descuento: importes.descuento,
        impuestoAdicional: importes.impuesto,
        subtotal: importes.subtotal,
      };
    });

  if (detalles.length === 0) {
    throw new Error('Ingresa al menos una línea facturada.');
  }

  const importes = validarImportesFactura(
    detalles,
    totalDeclarado,
  );

  if (anterior && !importes.conforme) {
    throw new Error(importes.errores.join(' '));
  }

  // No genera una versión artificial si no existen cambios.
  if (anterior && anterior.estado === 'Borrador') {
    const normalizarLineas = (lineas: DetalleFactura[]) =>
      [...lineas]
        .sort((a, b) => a.idDetalleOrden - b.idDetalleOrden)
        .map((linea) => [
          linea.idDetalleOrden,
          linea.cantidad,
          linea.precioUnitario,
          linea.descuento ?? 0,
          linea.impuestoAdicional ?? 0,
          linea.subtotal,
        ]);

    const sinCambios =
      anterior.numeroFactura === numero &&
      anterior.fechaEmision === datos.fechaEmision &&
      anterior.condicionPago === datos.condicionPago &&
      anterior.totalDeclarado === totalDeclarado &&
      JSON.stringify(normalizarLineas(anterior.detalles)) ===
        JSON.stringify(normalizarLineas(detalles));

    if (sinCambios) {
      throw new Error('No hay cambios para guardar.');
    }
  }

  const historial = anterior
    ? conservarVersion(anterior)
    : undefined;

  const factura: Factura = {
    idFactura:
      anterior?.idFactura ??
      siguienteId(compras.facturas.map((item) => item.idFactura)),

    numeroFactura: numero,

    totalDeclarado:
      totalDeclarado === undefined
        ? undefined
        : redondear(totalDeclarado),

    idOrden: orden.idOrden,
    idProveedor: proveedor.idProveedor,

    razonSocialProveedor:
      anterior?.razonSocialProveedor ?? proveedor.razonSocial,

    nitProveedor:
      anterior?.nitProveedor ?? proveedor.nitRuc,

    fechaEmision: datos.fechaEmision,
    fechaRegistro: anterior?.fechaRegistro ?? fechaHoy(),
    condicionPago: datos.condicionPago,
    moneda: 'BOB',

    version: anterior ? (anterior.version ?? 1) + 1 : 1,
    fechaVersion: new Date().toISOString(),
    historialVersiones: historial,
    // SCRUM-678: el historial de matching sigue a la factura entre versiones.
    historialMatching: anterior ? historialDe(anterior) : undefined,
    // SCRUM-680: las devoluciones (y su observación) se conservan en la nueva versión.
    devoluciones: anterior?.devoluciones,
    // SCRUM-681: las aprobaciones anteriores quedan como historial (no valen para la nueva versión).
    aprobaciones: anterior?.aprobaciones,

    detalles,
    subtotalBruto: importes.bruto,
    descuentoTotal: importes.descuentos,
    impuestoTotal: importes.impuestos,
    total: importes.total,
    estado: 'Borrador',
  };

  if (
    ![
      factura.total,
      factura.subtotalBruto,
      factura.descuentoTotal,
      factura.impuestoTotal,
    ].every(
      (valor) =>
        valor !== undefined &&
        Number.isSafeInteger(Math.round(valor * 100)),
    ) ||
    factura.total <= 0
  ) {
    throw new Error(
      'El total debe ser positivo y estar dentro del rango admitido.',
    );
  }

  actualizarCompras((actual) => {
    verificarFacturaDuplicada(
      actual,
      proveedor.idProveedor,
      numero,
      anterior?.idFactura,
    );

    if (edicion) {
      const vigente = actual.facturas.find(
        (item) => item.idFactura === edicion.idFactura,
      );

      if (
        !vigente ||
        !esFacturaEditable(vigente) ||
        (vigente.version ?? 1) !== edicion.versionEsperada
      ) {
        throw new Error(
          'La factura cambió. Abre nuevamente su detalle.',
        );
      }
    }

    return {
      ...actual,

      facturas: anterior
        ? actual.facturas.map((item) =>
            item.idFactura === factura.idFactura
              ? factura
              : item,
          )
        : [...actual.facturas, factura],

      mensaje: anterior
        ? `Factura ${factura.numeroFactura} corregida. Versión ${factura.version}.`
        : `Factura ${factura.numeroFactura} guardada como borrador.`,

      tipoMensaje: 'exito',
    };
  });

  return factura;
}

/** Compara factura, orden y recepción línea por línea. */
export function calcularMatching(
  compras: EstadoCompartido,
  factura: Factura,
): ResultadoMatching {
  const orden = compras.ordenes.find(
    (item) => item.idOrden === factura.idOrden,
  );

  const tolerancia =
    catalogos.toleranciaMatchingPorcentaje / 100;

  const observaciones: string[] = [];

  if (!orden) {
    return {
      fecha: new Date().toISOString(),
      conforme: false,
      totalOrden: 0,
      totalFacturado: factura.total,
      lineas: [],
      observaciones: [
        'La orden de compra asociada no existe.',
      ],
    };
  }

  const aceptadas = aceptadasPorLinea(
    compras,
    orden.idOrden,
  );

  const facturadasAntes = facturadasPorLinea(
    compras,
    orden.idOrden,
    factura.idFactura,
  );

  const lineas: LineaMatching[] = factura.detalles.map(
    (detalle) => {
      const lineaOrden = orden.detalles.find(
        (item) => item.idDetalle === detalle.idDetalleOrden,
      );

      const precioOrden = precioUnitarioOrden(
        orden,
        detalle.idDetalleOrden,
      );

      const disponible =
        (aceptadas.get(detalle.idDetalleOrden) ?? 0) -
        (facturadasAntes.get(detalle.idDetalleOrden) ?? 0);

      const problemas: string[] = [];

      if (!lineaOrden) {
        problemas.push('No existe en la orden.');
      }

      if (detalle.cantidad > disponible) {
        problemas.push(
          `Se facturan ${detalle.cantidad} pero solo hay ` +
            `${Math.max(0, disponible)} aceptadas sin facturar.`,
        );
      }

      if (
        Math.abs(precioNetoFacturado(detalle) - precioOrden) >
        precioOrden * tolerancia
      ) {
        problemas.push(
          `Precio facturado distinto al de la orden (Bs ${precioOrden.toFixed(2)}).`,
        );
      }

      return {
        idDetalleOrden: detalle.idDetalleOrden,
        descripcion: detalle.descripcion,
        cantidadOrdenada: lineaOrden?.cantidad ?? 0,
        cantidadAceptada:
          aceptadas.get(detalle.idDetalleOrden) ?? 0,
        cantidadFacturada: detalle.cantidad,
        precioOrden,
        precioFacturado: precioNetoFacturado(detalle),
        conforme: problemas.length === 0,
        observacion: problemas.join(' ') || 'Conforme',
      };
    },
  );

  const totalOrden = redondear(
    lineas.reduce(
      (total, linea) =>
        total + linea.cantidadFacturada * linea.precioOrden,
      0,
    ),
  );

  if (lineas.some((linea) => !linea.conforme)) {
    observaciones.push(
      'Hay diferencias de cantidad o precio. Solicita al proveedor una factura corregida o una nota de crédito.',
    );
  }

  return {
    fecha: new Date().toISOString(),
    conforme:
      lineas.length > 0 &&
      lineas.every((linea) => linea.conforme),
    totalOrden,
    totalFacturado: factura.total,
    lineas,
    observaciones,
  };
}

function cambiarFactura(
  idFactura: number,
  cambio: (
    factura: Factura,
    compras: EstadoCompartido,
  ) => Factura,
  mensaje: string,
) {
  actualizarCompras((actual) => ({
    ...actual,
    facturas: actual.facturas.map((factura) =>
      factura.idFactura === idFactura
        ? cambio(factura, actual)
        : factura,
    ),
    mensaje,
    tipoMensaje: 'exito',
  }));
}

/** SCRUM-672: registra una sola remisión de la versión vigente. */
export function remitirFactura(
  idFactura: number,
  versionEsperada: number,
): void {
  actualizarCompras((actual) => {
    const factura = actual.facturas.find(
      (item) => item.idFactura === idFactura,
    );

    if (!factura) {
      throw new Error('No se encontró la factura.');
    }

    const version = factura.version ?? 1;

    if (version !== versionEsperada) {
      throw new Error(
        'La versión cambió. Revisa la factura nuevamente.',
      );
    }

    if (
      factura.remisionMatching?.version === version ||
      factura.estado !== 'Borrador'
    ) {
      throw new Error(
        'Esta versión no está disponible para remisión.',
      );
    }

    const orden = actual.ordenes.find(
      (item) => item.idOrden === factura.idOrden,
    );

    if (
      !orden ||
      !orden.numero ||
      !factura.idProveedor ||
      !factura.razonSocialProveedor.trim() ||
      !factura.nitProveedor.trim()
    ) {
      throw new Error(
        'Faltan las referencias obligatorias del proveedor o de la orden.',
      );
    }

    if (
      !/^[A-Za-z0-9-]{1,20}$/.test(
        factura.numeroFactura.trim(),
      ) ||
      !/[A-Za-z0-9]/.test(factura.numeroFactura)
    ) {
      throw new Error('El número de factura no es válido.');
    }

    if (
      !factura.fechaEmision ||
      factura.fechaEmision > fechaHoy() ||
      !catalogos.condicionesPagoFactura.some(
        (item) => item.codigo === factura.condicionPago,
      )
    ) {
      throw new Error(
        'Revisa la fecha de emisión y condición de pago.',
      );
    }

    verificarFacturaDuplicada(
      actual,
      factura.idProveedor,
      factura.numeroFactura,
      factura.idFactura,
    );

    const ids = new Set(
      factura.detalles.map((linea) => linea.idDetalleOrden),
    );

    if (
      ids.size !== factura.detalles.length ||
      factura.detalles.some(
        (linea) =>
          !orden.detalles.some(
            (item) => item.idDetalle === linea.idDetalleOrden,
          ),
      )
    ) {
      throw new Error(
        'Las líneas de factura deben pertenecer a la orden y no repetirse.',
      );
    }

    const importes = validarImportesFactura(
      factura.detalles,
      factura.totalDeclarado,
      factura,
    );

    if (!importes.conforme) {
      throw new Error(importes.errores.join(' '));
    }

    const remitida: Factura = {
      ...factura,
      version,
      estado: 'Registrada',

      remisionMatching: {
        referencia: `FAC-${factura.idFactura}-V${version}`,
        version,
        idOrden: orden.idOrden,
        numeroOrden: orden.numero,
        fecha: new Date().toISOString(),
      },
    };

    return {
      ...actual,

      facturas: actual.facturas.map((item) =>
        item.idFactura === idFactura ? remitida : item,
      ),

      mensaje:
        `Remisión local registrada: factura ` +
        `${factura.numeroFactura}, versión ${version}.`,

      tipoMensaje: 'exito',
    };
  });
}

export function validarFactura(idFactura: number): void {
  const previa = obtenerCompras().facturas.find((item) => item.idFactura === idFactura);
  const intentosPrevios = previa ? historialDe(previa).length : 0;

  cambiarFactura(
    idFactura,
    (factura, compras) => {
      if (factura.estado === 'Borrador') {
        throw new Error(
          'Primero debe remitirse el borrador a matching.',
        );
      }

      const resultado = calcularMatching(compras, factura);
      // SCRUM-678: conserva cada resultado; sin cambios no se registra otro.
      const historialMatching = registrarEvaluacion(compras, factura, resultado);

      const condicion = catalogos.condicionesPagoFactura.find(
        (item) => item.codigo === factura.condicionPago,
      );

      return {
        ...factura,
        resultadoMatching: resultado,
        historialMatching,

        estado: resultado.conforme
          ? 'Validada'
          : 'Con inconsistencias',

        fechaVencimiento: resultado.conforme
          ? sumarDias(
              factura.fechaEmision,
              condicion?.dias ?? 0,
            )
          : undefined,
      };
    },
    intentosPrevios === 0
      ? 'Validación de tres vías ejecutada.'
      : `Matching repetido: se registró el intento ${intentosPrevios + 1} y se conserva el historial.`,
  );
}

export function enviarAPagos(idFactura: number): void {
  cambiarFactura(
    idFactura,
    (factura) => {
      if (factura.estado !== 'Validada') {
        throw new Error(
          'Solo se envían a pagos facturas validadas.',
        );
      }

      if (!puedeAprobarse(factura)) {
        throw new Error('Esta versión fue devuelta para corrección y no puede aprobarse.');
      }

      // SCRUM-681: solo la versión aprobada pasa al procesamiento financiero.
      if (!aprobacionVigente(factura)) {
        throw new Error('El jefe de compras debe aprobar esta versión antes de enviarla a pagos.');
      }

      return {
        ...factura,
        estado: 'Enviada a pagos',
        fechaEnvioPagos: fechaHoy(),
      };
    },
    'Factura remitida a Gestión de Pagos y datos enviados a Contabilidad.',
  );
}

export function rechazarFactura(idFactura: number): void {
  cambiarFactura(
    idFactura,
    (factura) => ({
      ...factura,
      estado: 'Rechazada',
    }),
    'Factura rechazada. Las cantidades quedan libres para registrar una factura con otro número.',
  );
}