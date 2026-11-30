# Integración Frontend-Backend: Facturación

Documento central para los contratos de integración del módulo de Facturación.
Las secciones distinguen el comportamiento presente en el frontend/backend de
las propuestas o brechas que aún requieren acuerdo.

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

## Envío de facturas aprobadas a Facturación mediante Pub/Sub.

### Estado actual en el frontend

- La sección **Envío a Facturación** se encuentra en
  `/facturacion/envio-facturacion`.
- `EnvioFacturacion.tsx` lista facturas en estado `Validada` o `Enviada a
  pagos` que tienen una aprobación vigente en la versión actual. La vigencia
  reutiliza `aprobacionVigente(factura)`, que exige que coincidan la versión y
  el último intento de matching.
- La confirmación llama al servicio real de frontend
  `envioFacturacionApi.ts`; no simula respuestas de publicación. La UI presenta
  el estado devuelto por backend y conserva en el almacén compartido la última
  respuesta consultada para sobrevivir navegación/recarga.
- Los estados del envío se muestran separados del estado de `Factura`. El
  frontend no cambia `Factura.estado` al recibir `PUBLICADO` ni presenta eso
  como recepción o procesamiento por el sistema externo.
- La UI compara la versión devuelta por backend con la versión que se confirmó.
  Actualmente el endpoint no recibe `versionEsperada`; ver la brecha descrita
  abajo.

### Tipos y solicitud

Tipos del frontend en `front/src/modulos/facturacion/tipos/index.ts`:

- `EnvioFacturacionResponse`: respuesta REST del backend.
- `SolicitudEnvioFacturacion`: respuesta adaptada para persistir y representar
  el estado en la UI.
- `EstadoEnvioFacturacionBackend`: estados que devuelve el backend.
- `EstadoPublicacionEnvioFacturacion`: etiquetas presentadas por el frontend.

Al backend, el frontend envía actualmente:

```json
{
  "usuarioSolicitante": "usuario"
}
```

La factura se identifica por el `idFactura` de la ruta. El endpoint actual no
acepta versión ni identificadores de evento/idempotencia del cliente; backend
obtiene la versión actual y genera esos identificadores.

La respuesta REST existente `EnvioFacturacionResponse` incluye:

```json
{
  "idSolicitud": 42,
  "idFactura": 8,
  "numeroFactura": "FAC-008",
  "versionFactura": 2,
  "eventId": "EVT-FAC-8-V2-AB12CD34",
  "correlationId": "CORR-ORD-3-FAC-8",
  "topicoDestino": "projects/.../topics/...",
  "estadoEnvio": "PUBLICADO",
  "messageIdPubSub": "pubsub-message-id",
  "intentos": 1,
  "fechaCreacion": "2026-11-29T12:00:00",
  "fechaPublicacion": "2026-11-29T12:00:01",
  "reintentoIdempotente": false,
  "mensaje": "Factura validada registrada y publicada en Pub/Sub correctamente."
}
```

El `idSolicitud` es asignado por la base de datos. El backend crea un `eventId`
una vez por primera solicitud y lo conserva en reintentos; el control de
duplicados se realiza en backend por `(idFactura, versionFactura)`. El frontend
no genera una segunda solicitud al reintentar: vuelve a llamar el mismo
endpoint, que recupera el registro existente.

El `correlationId` actual se construye como
`CORR-ORD-{idOrden}-FAC-{idFactura}`. Es estable para la factura, pero no
distingue versiones. Se recomienda agregar `-V{versionFactura}` y ajustar
consumidores/consultas de respuestas para correlacionar sin ambigüedad cuando
se envíen varias versiones de una factura.

### Estados y transiciones

| Backend | Etiqueta frontend | Significado |
| --- | --- | --- |
| Sin solicitud | Pendiente de envío | La versión aprobada todavía no tiene solicitud conocida. Durante el POST se presenta también como operación en curso. |
| `PENDIENTE_PUBLICACION` | Pendiente de publicación | El backend registró la solicitud, pero no confirmó publicación. |
| `PUBLICADO` | Publicada | El backend recibió ACK de Pub/Sub; no confirma recepción ni procesamiento externo. |
| `ERROR_PUBLICACION` | Error de publicación | El backend guardó un error de publicación; la UI permite reintentar mediante el mismo POST. |

El endpoint actual responde después de llamar al publisher y esperar su
resultado. El publicador usa Pub/Sub, pero `publish(...).get()` bloquea hasta el
ACK; por tanto, el endpoint no implementa por sí solo una respuesta HTTP
inmediata de trabajo en segundo plano. Para una operación verdaderamente
asíncrona, backend debería usar outbox/worker o mecanismo equivalente y devolver
`PENDIENTE_PUBLICACION` antes de completar la publicación.

### Endpoints y servicios

**Ya existentes en el backend** (`ms-facturacion-matching`):

- `POST /api/facturas/{idFactura}/enviar-facturacion`, cuerpo opcional
  `EnviarFacturaRequest.usuarioSolicitante`.
- `GET /api/facturas/{idFactura}/envios-facturacion`, historial de respuestas
  `EnvioFacturacionResponse`.
- `FacturaEnvioService` valida aprobación/estado desde el backend, registra la
  solicitud y publica `FACTURA_COMPRA_VALIDADA` usando
  `PubSubFacturacionPublisher`.
- `FacturaEnvioService` bloquea la factura y vuelve a usar la solicitud/eventId
  existente para estados publicados, pendientes o fallidos; errores de
  publicación se conservan con estado `ERROR_PUBLICACION`.
- El backend modifica su propia factura a `ENVIADA_FACTURACION` tras un ACK.
  Ese estado no se escribe en la factura local del frontend y no se debe
  interpretar como confirmación del sistema consumidor.

**Conexión añadida en frontend**:

- `servicios/api/configuracion.ts` configura `VITE_API_FACTURACION` con
  `/srv/facturacion` por defecto.
- `servicios/api/endpoints.ts` centraliza POST e historial GET.
- `servicios/envioFacturacionApi.ts` usa el cliente HTTP autenticado, adapta
  estados del backend y guarda respuestas en `solicitudesEnvioFacturacion`.
- En desarrollo, Vite reenvía `/srv/facturacion` a `localhost:8085`; nginx usa
  `facturacion:8085`. El backend configura ese puerto en
  `application.yml`.

**Disponibilidad de despliegue**: el código fuente del microservicio existe,
pero actualmente `docker-compose.yml` no declara el servicio ni su base de
datos. Por ello, la ruta nginx requiere que el servicio `facturacion` esté
desplegado en esa red; si no está disponible, el cliente muestra el error HTTP
y no presenta una publicación ficticia.

### Evento Pub/Sub actual

`FacturaEnvioService` construye `EventoFacturaValidadaPayload`. La estructura
actual incluye:

```json
{
  "eventId": "EVT-FAC-8-V2-AB12CD34",
  "correlationId": "CORR-ORD-3-FAC-8",
  "tipoEvento": "FACTURA_COMPRA_VALIDADA",
  "origen": "MS_FACTURACION_MATCHING",
  "fechaEvento": "2026-11-29T12:00:00",
  "idFactura": 8,
  "versionFactura": 2,
  "idOrden": 3,
  "numeroFactura": "FAC-008",
  "idProveedor": 12,
  "nitProveedor": "123456",
  "razonSocialProveedor": "Proveedor S.A.",
  "fechaEmision": "2026-11-20",
  "fechaVencimiento": "2026-12-20",
  "condicionPago": "CREDITO_30",
  "moneda": "BOB",
  "montoTotal": 1250.5,
  "saldoPendiente": 1250.5,
  "estadoFactura": "VALIDADA",
  "idValidacion": 90,
  "resultadoValidacion": "APROBADA",
  "fechaValidacion": "2026-11-29T11:50:00",
  "responsableValidacion": "usuario",
  "detalles": [
    {
      "idDetalle": 15,
      "idDetalleOrden": 5,
      "idProducto": 100,
      "descripcion": "Producto",
      "cantidad": 2,
      "precio": 625.25,
      "descuento": 0,
      "impuestoAdicional": 0,
      "subtotal": 1250.5
    }
  ]
}
```

El publisher envía el JSON como cuerpo Pub/Sub y agrega atributos `eventId`,
`correlationId`, `tipoEvento`, `idFactura`, `versionFactura` y `origen`.

### Brechas y acuerdos necesarios

- `Factura` y sus aprobaciones del frontend siguen guardándose localmente; el
  registro del frontend no sincroniza la factura con `ms-facturacion-matching`.
  El endpoint necesita un `idFactura` que exista en la base de datos backend.
  Antes de producción debe acordarse cómo garantizar ese ID canónico y cómo
  sincronizar la aprobación vigente.
- La UI comprueba localmente estado, versión y referencia de aprobación antes
  de enviar; backend vuelve a validar que su factura esté aprobada. Sin
  embargo, el endpoint actual no recibe la versión confirmada. Se recomienda
  agregar `versionEsperada` a `EnviarFacturaRequest` y rechazar la operación si
  difiere de la versión actual bloqueada en backend.
- La clave idempotente debe permanecer única por factura y versión y
  transaccional en backend. `eventId` y `correlationId` no deben regenerarse en
  reintentos. Un posible encabezado `Idempotency-Key` debe mapear a esa misma
  clave, no crear otra solicitud.
- Backend debe devolver en historial el error concreto de publicación
  (`ultimoError`); actualmente el historial mapea el mensaje genérico
  `"Registro de salida"`, aunque el POST fallido informa el error original.
- El frontend solo considera `PUBLICADO` como ACK de Pub/Sub. La confirmación
  del sistema consumidor debe venir por un evento/respuesta correlacionada
  independiente. `POST /api/facturas/simular-respuesta-facturacion` es una
  ruta simuladora existente y no se usa como confirmación real en esta UI.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/EnvioFacturacion.tsx`,
  `front/src/modulos/facturacion/paginas/EnvioFacturacion.css` y
  `front/src/modulos/facturacion/servicios/envioFacturacionApi.ts`.
- Modificados: `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/estado/almacenCompras.ts`,
  `front/src/servicios/api/configuracion.ts`,
  `front/src/servicios/api/endpoints.ts`, `front/vite.config.ts`,
  `front/nginx.conf`, `front/Dockerfile`, `front/.env.example` y este documento.
