# Integración Frontend-Backend: Facturación

Documento central para los contratos pendientes de integración del módulo de
Facturación. Esta primera sección cubre el registro de notas de crédito de
proveedores.

## Registro de notas de crédito de proveedores

### Estado actual en el frontend

- La pantalla se registra como la sección **Notas de crédito** en
  `/facturacion/notas-credito`.
- `NotasCredito.tsx` muestra el formulario y el listado de notas registradas.
- `servicios/notasCredito.ts` valida las referencias y crea el registro en el
  almacén local. No llama a un backend ni simula respuestas HTTP.
- `almacenCompras.ts` mantiene el estado común en memoria y `localStorage`
  (clave `erp-compras-v4`); incluye las notas y las conserva al reiniciar el
  resto de datos locales.
- La factura usa `Factura` y `EstadoFactura` del módulo de Facturación. El
  proveedor usa `Proveedor`; las devoluciones disponibles se obtienen mediante
  `consultarDevoluciones` del módulo de Recepción.
- La UI muestra facturas de estados `Registrada`, `Validada`,
  `Con inconsistencias` y `Enviada a pagos`, siempre que la factura, proveedor
  y orden mantengan referencias coherentes. Esto permite registrar ajustes
  por diferencias que el matching ya identifica, sin editar la factura.

### Datos y tipos actuales

`NotaCredito` es el modelo local actual:

```ts
interface NotaCredito {
  idNotaCredito: number;
  numeroNota: string;
  idProveedor: number;
  idFactura: number;
  idDevolucion?: string;
  fechaEmision: string; // YYYY-MM-DD
  importe: number; // BOB, con hasta dos decimales
  motivo?: string;
  estado: 'Pendiente de aplicación';
  fechaRegistro: string; // ISO 8601
}
```

`DatosRegistroNotaCredito` acepta los mismos datos de entrada; `importe` llega
como texto del formulario y se valida antes de convertirse a número.

```ts
interface DatosRegistroNotaCredito {
  numeroNota: string;
  idProveedor: number;
  idFactura: number;
  idDevolucion?: string;
  fechaEmision: string;
  importe: string;
  motivo?: string;
}
```

### Campos y validaciones actuales

Obligatorios: proveedor, factura, número de nota, fecha de emisión e importe.
El motivo/descripcion y la devolución son opcionales.

- El proveedor debe existir en el almacén.
- La factura debe existir, pertenecer al proveedor seleccionado, conservar una
  orden cuyo proveedor coincida y estar en un estado apto para ajuste.
- El número no puede estar vacío.
- Fecha obligatoria en formato `YYYY-MM-DD`, fecha calendario real y no futura.
- Importe numérico, finito, mayor que cero y con máximo dos decimales.
- Si se selecciona una devolución, debe existir entre las devoluciones
  calculadas para la misma orden de la factura.
- Un registro queda siempre en `Pendiente de aplicación`; no cambia el total,
  el estado ni las aprobaciones de la factura y no marca la nota como validada o
  aplicada.
- Los errores se presentan en el formulario y en la notificación global; el
  registro exitoso se anuncia mediante la notificación global.

La unicidad local se comprueba por la combinación
`idProveedor + numeroNota`, comparando el número con `trim()` y mayúsculas
(`toLocaleUpperCase('es-BO')`). La escritura en el almacén es síncrona y la
validación del duplicado se repite contra el estado actual durante el guardado.
La garantía frente a escrituras concurrentes de múltiples clientes deberá
imponerse también en el backend.

### Relaciones actuales

- `NotaCredito.idProveedor` refiere a `Proveedor.idProveedor`.
- `NotaCredito.idFactura` refiere a `Factura.idFactura`; la factura aporta
  también el proveedor y la orden de compra asociados.
- `NotaCredito.idDevolucion` refiere al identificador de una devolución
  devuelta por `consultarDevoluciones`. La elegibilidad se limita a devoluciones
  que comparten `idOrden` con la factura.
- La devolución existente se deriva de las recepciones validadas y sus
  cantidades rechazadas; el almacén guarda sus resoluciones en
  `resolucionesDevoluciones`, no una entidad de devolución editable.

### Contrato backend propuesto (aún no implementado)

El frontend necesita que el backend exponga:

- Proveedores disponibles para el usuario.
- Facturas de compra ajustables con sus identificadores, proveedor, orden,
  número, fecha, estado e importe.
- Devoluciones vinculables con identificador estable, recepción/orden,
  proveedor y contexto de la factura.
- Notas ya registradas para mostrar el historial y detectar duplicados, con su
  estado y referencias.
- Errores de validación de proveedor, factura/devolución no relacionadas y
  conflicto de duplicado (HTTP 409 sugerido).

Al backend, el formulario deberá enviar:

```json
{
  "numeroNota": "NC-001",
  "idProveedor": 12,
  "idFactura": 34,
  "idDevolucion": "DEV-56-78",
  "fechaEmision": "2026-11-29",
  "importe": 125.5,
  "motivo": "Ajuste por diferencia de cantidad"
}
```

`idDevolucion` y `motivo` se omiten cuando no se informan. El frontend no
debería decidir el estado final en el contrato de creación; el servidor debe
crear la nota en estado pendiente de aplicación. La respuesta debe incluir el
identificador persistente asignado por backend, datos normalizados, referencias
confirmadas y estado.

### Operaciones sugeridas para la integración

No hay endpoints ni cliente API de notas de crédito implementados actualmente.
Como contrato por definir con Backend, se proponen:

- `GET /api/proveedores` (o reutilizar el listado de proveedores existente).
- `GET /api/facturas-compra?proveedorId={id}&ajustables=true`.
- `GET /api/devoluciones?ordenCompraId={id}` para poblar la selección
  contextual.
- `GET /api/notas-credito?proveedorId={id}` para historial/duplicados.
- `POST /api/notas-credito` con el cuerpo descrito; respuesta `201` al crear,
  `409` para duplicado y `400`/`422` para datos o relaciones inválidas.

El backend debe persistir la nota y garantizar unicidad de proveedor+número con
una restricción transaccional, verificar la pertenencia de factura y devolución
y dejar la nota pendiente. La aplicación del crédito, validación posterior,
autorización, auditoría y efecto financiero sobre la factura quedan fuera del
alcance de esta pantalla y requieren operaciones/reglas acordadas aparte.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/NotasCredito.tsx`,
  `front/src/modulos/facturacion/paginas/NotasCredito.css`,
  `front/src/modulos/facturacion/servicios/notasCredito.ts` y este documento.
- Modificados: `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/modulos/facturacion/modulo.tsx` y `front/src/estado/almacenCompras.ts`.
