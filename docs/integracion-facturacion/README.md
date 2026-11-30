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

## Recepción de respuestas de Facturación

### Estado actual en el frontend

- La sección **Respuestas de Facturación** se registra en
  `/facturacion/respuestas-facturacion`.
- `RespuestasFacturacion.tsx` consulta el resultado por factura, muestra la
  aceptación o el rechazo y conserva los identificadores de correlación y
  eventos para seguir la trazabilidad hasta la factura y la solicitud original.
- `respuestasFacturacionApi.ts` consulta primero el historial de envíos y
  después las respuestas. Antes de guardar una respuesta, exige que
  `idSolicitud`, `idFactura`, `versionFactura`, `eventIdOriginal` y
  `correlationId` coincidan con exactamente una solicitud publicada. También
  valida el resultado, los campos requeridos y los identificadores duplicados.
- Una respuesta repetida con el mismo `responseEventId` y el mismo contenido se
  conserva una sola vez. Resultados contradictorios para el mismo evento o más
  de una respuesta de negocio distinta para una solicitud se muestran como
  error de integración y no se guardan.
- `respuestasFacturacion` se conserva en el almacén compartido
  `almacenCompras.ts` y en `localStorage` con la clave `erp-compras-v4`. Las
  facturas originales no se modifican. Si una consulta falla, la UI informa el
  error y conserva la última respuesta consultada correctamente.
- La factura original se abre en Validación con el identificador de factura;
  la solicitud se abre en Envío a Facturación con su ancla. La publicación del
  mensaje y la aceptación/rechazo de negocio se presentan como eventos
  distintos.
- Los errores HTTP y las respuestas con estructura o correlación inválidas no
  se convierten en resultados aceptados/rechazados. La pantalla permite
  reintentar la consulta.

### Tipos y estructura consultada

En `front/src/modulos/facturacion/tipos/index.ts`:

- `RespuestaFacturacionApi` representa la respuesta REST del backend.
- `ResultadoRespuestaFacturacion` restringe los resultados de negocio a
  `ACEPTADA` y `RECHAZADA`.
- `RespuestaFacturacion` es el dato validado que se conserva en frontend e
  incluye `fechaConsulta`.

El GET existente devuelve una lista con la estructura siguiente (campos tal
como los declara `RespuestaFacturacionConsultaResponse` en backend):

```json
{
  "idRespuesta": 51,
  "responseEventId": "RESP-FAC-51",
  "resultado": "RECHAZADA",
  "motivo": "Diferencia en el importe declarado",
  "codigoExternoFacturacion": "IMPORTE_DIFERENTE",
  "fechaRespuestaExterna": "2026-11-29T12:15:00",
  "fechaRecepcionErp": "2026-11-29T12:15:03",
  "idSolicitud": 42,
  "eventIdOriginal": "EVT-FAC-8-V2-AB12CD34",
  "correlationId": "CORR-ORD-3-FAC-8",
  "estadoSolicitud": "RECHAZADA_FACTURACION",
  "idFactura": 8,
  "numeroFactura": "FAC-008",
  "versionFactura": 2,
  "idOrden": 3,
  "razonSocialProveedor": "Proveedor S.A.",
  "montoTotalFactura": 1250.5,
  "saldoPendienteFactura": 1250.5,
  "estadoActualFactura": "RECHAZADA_FACTURACION",
  "idempotente": false,
  "mensaje": "Respuesta de Facturación (RECHAZADA) registrada y correlacionada con la factura."
}
```

`fechaRespuestaExterna`, `codigoExternoFacturacion`,
`montoTotalFactura` y `saldoPendienteFactura` pueden ser nulos según el DTO.
`fechaRecepcionErp`, IDs, número de factura, proveedor, versión, IDs de evento
y correlación, estado, `resultado`, `motivo`, `idempotente` y `mensaje` son
requeridos por el frontend actual. El backend exige `motivo` en el evento
entrante para ambas decisiones; la UI destaca el motivo en rechazos. Los
resultados distintos de `ACEPTADA` o `RECHAZADA` se consideran inválidos.

### Relación e idempotencia

- `idRespuesta` identifica el resultado persistido.
- `idSolicitud` enlaza la respuesta con `SolicitudEnvioFacturacion`.
- `idFactura` y `versionFactura` identifican la versión original remitida.
- `eventIdOriginal` debe ser el `eventId` de la solicitud; `correlationId` debe
  coincidir con esa misma solicitud. `responseEventId` identifica el evento
  entrante y permite detectar su repetición.
- `estadoSolicitud` representa el resultado de negocio
  (`ACEPTADA_FACTURACION` o `RECHAZADA_FACTURACION`), no el ACK de publicación.
  `fechaRecepcionErp` indica cuándo el ERP guardó la respuesta; la fecha externa
  puede faltar.
- Backend `FacturaRespuestaService` ya comprueba idempotencia por
  `responseEventId` y evita guardar otra respuesta para la misma solicitud.
  Frontend verifica duplicados en la respuesta GET, pero la garantía de
  idempotencia transaccional y las restricciones únicas pertenecen al backend.
- La respuesta debe enlazarse a una sola solicitud y a la factura que esa
  solicitud referencia. El frontend rechaza una respuesta que no coincida de
  forma única con el historial publicado. Esto no sustituye las validaciones
  transaccionales del servidor.

### Endpoints y componentes

**Ya existentes en backend** (`ms-facturacion-matching`):

- `GET /api/facturas/{idFactura}/respuesta-facturacion` devuelve las respuestas
  persistidas de la factura; una factura existente sin respuestas devuelve una
  lista vacía. La factura debe existir en la base de datos del microservicio.
- `GET /api/facturas/{idFactura}/envios-facturacion` devuelve el historial que
  frontend usa para verificar la correlación.
- `FacturaRespuestaService` persiste el resultado, asocia respuesta, solicitud
  y factura y actualiza los estados de la solicitud y de la factura dentro del
  backend. `estadoActualFactura` solo describe el registro backend; frontend no
  sobrescribe su factura local con ese valor.

**Implementados en frontend**:

- `servicios/api/endpoints.ts` centraliza el GET de respuestas.
- `servicios/respuestasFacturacionApi.ts` utiliza el cliente HTTP existente,
  obtiene primero los envíos, valida el contrato y actualiza el almacén local.
- `paginas/RespuestasFacturacion.tsx` implementa la consulta, estados de carga,
  ausencia de resultados, errores y acceso a los registros relacionados.
- `paginas/EnvioFacturacion.tsx` proporciona el ancla de solicitud y
  `paginas/ValidacionFacturas.tsx` admite el enlace a la factura original.
- `modulo.tsx` agrega la sección; `tipos/index.ts` declara los tipos de
  respuesta; `almacenCompras.ts` persiste la colección local.

Frontend no necesita un endpoint de escritura para esta HU ni invoca
`POST /api/facturas/simular-respuesta-facturacion`.

### Responsabilidades y brechas de integración

**Existe en el backend:** el GET de consulta, el servicio de persistencia y
deduplicación y `PubSubFacturacionConsumer.simularRecepcionDesdeFacturacion`.
El POST `/api/facturas/simular-respuesta-facturacion` solo llama a ese método
simulador e imprime el evento; no es una suscripción Pub/Sub ni debe usarse
como ingreso de producción.

**Pendiente de implementar o confirmar en backend**:

- Crear una suscripción real al tópico/cola de respuestas del sistema de
  Facturación e invocar `FacturaRespuestaService` desde el consumidor, con
  ACK/NACK, reintentos, manejo de mensajes inválidos y observabilidad.
- Validar que el evento correlacione por `eventIdOriginal` y `correlationId`
  con la misma solicitud. El servicio actual puede buscar por `correlationId`
  cuando no encuentra `eventIdOriginal` y toma la primera coincidencia; debe
  evitarse aceptar una coincidencia ambigua o que enlace otra versión.
- Mantener restricciones transaccionales para `responseEventId` y una
  respuesta definitiva por solicitud, y verificar que la factura pertenezca a
  la solicitud correlacionada antes de cambiar estados.
- Acordar cómo frontend recibirá las facturas canónicas. Actualmente las
  facturas y aprobaciones del frontend son locales, mientras que el endpoint
  devuelve 404 si `idFactura` no existe en backend. Los IDs de ambos lados deben
  corresponder; la pantalla muestra el error si no coinciden.
- Mantener el GET de respuestas autenticado/autorizado y definir su respuesta
  de lista vacía/404 conforme a la factura existente. No se requiere un nuevo
  endpoint para refrescar: la UI repite los GET existentes.

El evento que backend debe consumir debe incluir al menos `responseEventId`,
`eventIdOriginal`, `correlationId`, `resultado`, `motivo` y, cuando estén
disponibles, `codigoExternoFacturacion` y `fechaRespuestaExterna`. El servidor
debe determinar la factura, versión y solicitud desde la correlación
persistida; no confiar en IDs de factura/version enviados por el emisor como
autoridad. Backend debe guardar una sola decisión de negocio y hacer consultable
la respuesta mediante el GET descrito arriba.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/RespuestasFacturacion.tsx`,
  `front/src/modulos/facturacion/paginas/RespuestasFacturacion.css` y
  `front/src/modulos/facturacion/servicios/respuestasFacturacionApi.ts`.
- Modificados: `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/modulos/facturacion/paginas/EnvioFacturacion.tsx`,
  `front/src/modulos/facturacion/paginas/ValidacionFacturas.tsx`,
  `front/src/servicios/api/endpoints.ts`,
  `front/src/estado/almacenCompras.ts` y este documento.

## Aplicación de notas de crédito y actualización de obligaciones

### Estado actual en el frontend

- La sección **Aplicar notas de crédito** está disponible en
  `/facturacion/aplicar-notas-credito`.
- `AplicarNotasCredito.tsx` consulta el historial backend de cada factura
  conocida por el almacén local. Muestra las notas y el estado de la
  obligación, y habilita la confirmación solo para una nota `VALIDADA` cuyo
  proveedor coincida con el de la factura local (si está disponible) y cuyo
  importe completo no exceda el saldo visible.
- `aplicacionNotaCreditoApi.ts` valida los datos del historial y del movimiento.
  La aplicación se confirma en UI únicamente después de recibir la respuesta
  del POST y volver a consultar el historial, verificando el estado aplicado,
  el movimiento asociado y el saldo no negativo.
- La UI no descuenta el saldo ni cambia el estado de la factura local antes de
  la respuesta. Si el POST se confirma pero falla la consulta de refresco, se
  informa el identificador de movimiento y se solicita actualizar el
  historial; repetir la misma nota es idempotente en el backend.
- La página muestra notas pendientes de validación, validadas/aplicables,
  aplicadas con su movimiento y las que no pueden aplicarse, por ejemplo por
  saldo insuficiente, obligación saldada/anulada o permisos insuficientes.
- No se utiliza `NotaCredito` local para llamar al endpoint: ese modelo usa
  `idNotaCredito` local y estado `Pendiente de aplicación`. La aplicación
  utiliza la nota persistida en backend (`idNota`) y su estado backend. La
  pantalla anterior de registro todavía guarda localmente y no crea ni valida
  una nota en backend; por ello una nota local pendiente no se puede aplicar
  hasta que esté registrada y validada en backend.

### Tipos y contratos utilizados

Los tipos de transporte están en
`front/src/modulos/facturacion/tipos/index.ts`:

- `HistorialAjustesObligacionApi` representa la obligación, su saldo, notas y
  movimientos.
- `NotaAjusteObligacionApi` representa cada nota retornada por el historial;
  sus estados backend son `PENDIENTE`, `VALIDADA`, `APLICADA` y `ANULADA`.
- `AplicacionNotaCreditoApi` representa un movimiento confirmado.
- `SolicitudAplicacionNotaCredito` representa el cuerpo que envía el frontend.

El frontend envía solamente el identificador de la nota y, si hay sesión, el
responsable:

```json
{
  "idNota": 22,
  "usuarioResponsable": "encargado.facturacion"
}
```

`usuarioResponsable` es opcional; `observacion` también existe en el DTO
backend, pero el frontend no la envía porque la interfaz actual no solicita una
observación. El frontend no envía importe, `idFactura`, proveedor ni saldo: el
backend debe obtener esos datos de la nota persistida y su obligación asociada.

Respuesta de `POST /api/notas-credito/aplicar`:

```json
{
  "idMovimiento": 103,
  "idFactura": 8,
  "numeroFactura": "FAC-008",
  "idNota": 22,
  "numeroNota": "NC-022",
  "saldoAnterior": 1250.5,
  "montoDescontado": 200.0,
  "saldoNuevo": 1050.5,
  "estadoFactura": "AJUSTADA_PARCIAL",
  "estadoNota": "APLICADA",
  "fechaAplicacion": "2026-11-29T22:50:00",
  "idempotente": false,
  "mensaje": "Nota de crédito aplicada correctamente."
}
```

El historial `GET /api/facturas/{idFactura}/historial-ajustes` incluye
identificadores de obligación (`idFactura`, `idOrden`, `idProveedor`), importe
original, notas aplicadas/pendientes, `saldoResultante`, permiso de saldo, las
notas y sus movimientos financieros. Cada nota incluye `idNota`,
`numeroNota`, `idDevolucion`, `fechaNota`, `motivo`, `monto`, `estado` y
`aplicadaEnSaldo`. Cada movimiento incluye `idMovimiento`, `idNota`,
`idFactura`, `saldoAnterior`, `montoDescontado`, `saldoNuevo`,
`fechaAplicacion`, estados e indicador `idempotente`. El saldo puede ser nulo
cuando el rol no tenga permiso para consultarlo; en ese caso el frontend no
habilita la aplicación.

### Validaciones, idempotencia y estados

- Solo se permite solicitar aplicación cuando el historial informa
  `VALIDADA`, no hay movimiento previo y el saldo está autorizado y es mayor
  que cero.
- Nota y factura deben corresponder al mismo proveedor. El backend guarda
  `idProveedor` y la factura relacionada en la nota; el frontend contrasta el
  proveedor backend con el de la factura local cuando esa referencia existe.
- Se aplica el importe total de la nota, no un importe parcial. Si supera el
  saldo, la UI deshabilita la aplicación y el backend rechaza también la
  solicitud. El saldo resultante debe ser no negativo.
- El frontend bloquea confirmaciones repetidas mientras el POST está en curso.
  El backend revisa `Idempotency-Key` y también si ya existe un movimiento para
  `idNota`; el endpoint acepta el header opcional y, si no se envía, genera la
  clave estable `NOTA-{idNota}`. El frontend omite el header y conserva el
  mismo `idNota` en reintentos, por lo que una repetición devuelve el
  movimiento existente en vez de descontar otra vez.
- Una nota pasa `PENDIENTE` → `VALIDADA` mediante la validación backend, y
  `VALIDADA` → `APLICADA` en la operación transaccional. `ANULADA` no es
  aplicable. La obligación se marca `SALDADA` si queda en cero o
  `AJUSTADA_PARCIAL` si conserva saldo.
- Backend bloquea la nota y factura durante la aplicación, comprueba saldo y
  estado, actualiza el saldo de la obligación y persiste un movimiento con
  saldo anterior, importe, saldo nuevo, fecha, usuario y observación. El total
  original de la factura no se modifica.
- Después del POST, frontend vuelve a pedir el historial. Solo entonces
  presenta saldo actualizado y el movimiento como resultado confirmado. No
  escribe el saldo en `Factura` ni altera movimientos anteriores.

### Endpoints: implementados y potenciales

**Ya existentes en backend** (`ms-facturacion-matching`):

- `POST /api/notas-credito/aplicar`, cuerpo `AplicarNotaCreditoRequest` con
  `idNota` obligatorio, `usuarioResponsable` y `observacion` opcionales;
  `Idempotency-Key` opcional. Devuelve `AplicacionNotaCreditoResponse`.
- `GET /api/facturas/{idFactura}/historial-ajustes`, incluye obligación,
  estado/saldo, notas vinculadas y movimientos. Acepta `X-Rol-Usuario`
  opcional; el servicio usa `ENCARGADO_FACTURACION` como valor por defecto y
  puede ocultar el saldo mediante `permisoVerSaldo`.
- `GET /api/notas-credito/factura/{idFactura}` devuelve notas de una factura.
- `GET /api/notas-credito/movimientos/factura/{idFactura}` devuelve sus
  movimientos de aplicación. La pantalla usa el historial agregado, que ya
  incluye movimientos, y no llama por separado a estos dos GET.
- `NotaCreditoAplicacionService` valida que la nota esté `VALIDADA`, que el
  saldo sea positivo y suficiente, y guarda aplicación/saldo/movimiento en
  transacción. Las repeticiones por clave o por nota devuelven el movimiento
  previo con `idempotente: true`.
- `MovimientoAjusteSaldo` declara restricciones únicas en `id_nota` y
  `clave_idempotencia`, además de los chequeos transaccionales del servicio,
  para impedir movimientos duplicados.

**Implementados en frontend**:

- `servicios/api/endpoints.ts` declara el POST de aplicación y el GET de
  historial.
- `servicios/aplicacionNotaCreditoApi.ts` valida respuestas, solicita la
  aplicación y permite verificarla contra el historial recién consultado.
- `paginas/AplicarNotasCredito.tsx` implementa consulta, elegibilidad,
  confirmación, errores, refresco, idempotencia visual y detalle de
  movimientos; `paginas/AplicarNotasCredito.css` define su presentación.
- `modulo.tsx` añade el acceso; `tipos/index.ts` declara los DTOs utilizados.

No se requiere un endpoint nuevo para aplicar una nota ni para refrescar una
obligación cuando se conoce `idFactura`: ambos contratos ya existen. El
frontend consulta el historial de las facturas conocidas en su almacén local;
si el backend y frontend no comparten el mismo `idFactura`, la consulta fallará
y se mostrará el error, no se supondrá un saldo.

### Brecha para listar notas sin depender de facturas locales

En el estado actual, las facturas y el registro de notas de crédito del
frontend siguen siendo locales, mientras que las notas validadas y obligaciones
aplicables viven en backend. La pantalla consulta un historial por cada
`idFactura` del almacén local. Para que la lista no dependa de sincronizar
previamente ese catálogo local, se propone —no está implementado— uno de estos
contratos:

- `GET /api/notas-credito/validadas` con notas `VALIDADA` y la referencia de su
  obligación/proveedor; o
- `GET /api/obligaciones-compra/con-notas-aplicables` con saldo visible y
  notas vinculadas.

La respuesta tendría que incluir identificadores canónicos, proveedor,
factura/obligación, saldo autorizado, importe de cada nota, estado y, si ya
fue aplicada, movimiento. Backend debe derivar los permisos del principal
autenticado (no confiar únicamente en `X-Rol-Usuario`) y garantizar
idempotencia/consistencia transaccional. Hasta que exista el listado
canónico, es necesario que los `idFactura` locales coincidan con los del
microservicio y que la nota se haya registrado y validado en backend.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/AplicarNotasCredito.tsx`,
  `front/src/modulos/facturacion/paginas/AplicarNotasCredito.css` y
  `front/src/modulos/facturacion/servicios/aplicacionNotaCreditoApi.ts`.
- Modificados: `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/servicios/api/endpoints.ts` y este documento.

## Consulta de obligaciones vencidas y próximas a vencer

### Estado de la implementación

- **Implementado en frontend:** sección `Seguimiento de vencimientos`, filtros
  por estado, fecha de corte y días de anticipación, tabla de obligaciones,
  importes y estados de carga, error y resultado vacío.
- **Implementado en backend:** consulta `GET /api/facturas/vencimientos`, con
  clasificación, filtrado, saldo pendiente efectivo y exclusión de facturas
  anuladas, saldadas o sin saldo.
- El frontend no mantiene un listado local ni calcula el saldo o la
  clasificación. Presenta la respuesta de Facturación y valida que sus
  identificadores no estén duplicados y que las filas respeten el filtro.

### Archivos involucrados

- Creados: `front/src/modulos/facturacion/paginas/SeguimientoVencimientos.tsx`
  y `front/src/modulos/facturacion/paginas/SeguimientoVencimientos.css`.
- Modificados: `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/modulos/facturacion/servicios/vencimientosApi.ts`,
  `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/servicios/api/endpoints.ts` y este documento.
- La vista se registra en la sección Facturación como **Seguimiento de
  vencimientos**. El servicio reutiliza validaciones de las obligaciones que
  ya consume `ProgramarVencimientos`; el endpoint y la configuración del
  cliente HTTP siguen el patrón existente.

### Contrato existente

El endpoint implementado por Backend es:

```http
GET /api/facturas/vencimientos
```

Parámetros de consulta opcionales:

| Parámetro | Valores / formato | Uso |
| --- | --- | --- |
| `estadoVencimiento` | `TODOS`, `VENCIDA`, `PROXIMA`, `EN_PLAZO`, `SIN_PROGRAMAR` | Filtra la clasificación. |
| `fechaCorte` | `YYYY-MM-DD` (`LocalDate`) | Fecha usada para clasificar. |
| `diasProximo` | Entero no negativo | Ventana de anticipación en días. |
| `idProveedor` | Identificador | Filtro opcional de proveedor. |
| `fechaDesde`, `fechaHasta` | `YYYY-MM-DD` | Límites opcionales de emisión, según el servicio Backend. |

La vista actual envía `estadoVencimiento`, `fechaCorte` y `diasProximo` para
cada consulta. Inicia con `TODOS`, la fecha local actual y **7 días**. Siete
días es el valor predeterminado del `SeguimientoVencimientosService` backend,
no una regla nueva del frontend. La ventana se puede cambiar y se acepta cero.
El uso de fecha ISO sin conversión horaria evita desplazar el corte de tipo
`LocalDate`.

Backend clasifica cada obligación respecto del corte:

- Sin fecha: `SIN_PROGRAMAR`.
- Fecha anterior al corte: `VENCIDA`.
- Fecha desde el corte hasta `fechaCorte + diasProximo`, ambos extremos
  incluidos: `PROXIMA`.
- Fecha posterior a la ventana: `EN_PLAZO`.
- Una obligación con vencimiento exactamente en el corte no se clasifica como
  vencida; con ventana cero queda en `PROXIMA`.

El repositorio excluye estados `ANULADA` y `SALDADA` y exige saldo efectivo
positivo. El saldo efectivo procede de `saldoPendiente` cuando está disponible
y, en su defecto, del importe total. La aplicación confirmada de una nota de
crédito actualiza ese saldo; una nota pendiente no se resta. El frontend muestra
`saldoPendiente` devuelto por Backend y no intenta recalcularlo.

### Datos de respuesta

La respuesta existente `SeguimientoVencimientosResponse` contiene los
parámetros de corte (`fechaCorte`, `diasProximo` y
`filtroEstadoVencimiento`), los contadores por estado, los totales
(`montoTotalVencido`, `montoTotalProximo`, `montoTotalEnPlazo` y
`saldoTotalPendiente`) y `obligaciones`.

Cada elemento de `obligaciones` contiene:

| Campo | Descripción |
| --- | --- |
| `idFactura` | Identificador de la obligación/factura; clave de deduplicación en la vista. |
| `numeroFactura`, `idOrden` | Referencia de factura y orden de compra. |
| `idProveedor`, `nitProveedor`, `razonSocialProveedor` | Identificación del proveedor. |
| `fechaEmision`, `fechaVencimiento` | Fechas ISO; el vencimiento puede ser `null`. |
| `condicionPago` | Condición de pago, puede ser `null`. |
| `moneda`, `montoTotal` | Moneda e importe original; pueden venir `null` si no están disponibles. |
| `saldoPendiente` | Saldo efectivo consolidado por Backend. |
| `estadoFactura` | Estado de la factura; las anuladas y saldadas no deben estar en la lista. |
| `estadoVencimiento` | `VENCIDA`, `PROXIMA`, `EN_PLAZO` o `SIN_PROGRAMAR`. |
| `diasDiferencia` | Días respecto al corte; negativo indica atraso y positivo, días restantes. |
| `prioridad` | Prioridad asignada por el servicio backend. |

`totalObligaciones` y `saldoTotalPendiente` representan el listado después del
filtro de estado seleccionado. Los contadores y montos por categoría del
resumen se calculan antes de ese filtro específico; no deben interpretarse
como los conteos de las filas visibles. La vista presenta el total de filas
filtradas y su saldo consolidado, además del corte y la ventana reportados.

### Integración y responsabilidades

- El servicio frontend consulta el endpoint existente, valida el corte y los
  parámetros recibidos, exige saldos positivos y estados compatibles con la
  presencia de fecha de vencimiento, y rechaza filas duplicadas o ajenas al
  filtro.
- La respuesta es la fuente de verdad para saldos, estados y resumen. Si el
  backend devuelve una respuesta inválida o un error HTTP (incluyendo
  autorización), la vista muestra el error en lugar de tratar datos anteriores
  como actuales.
- Backend debe seguir consolidando saldos considerando solo notas aplicadas,
  excluir estados anulados/saldados y obligaciones sin saldo, clasificar cada
  obligación una sola vez al corte y devolver conteos/totales consistentes con
  la selección vigente.
- La política de autorización efectiva para consultar obligaciones financieras
  debe ser aplicada y documentada por Backend; la vista no inventa roles ni
  considera la mera presencia de la ruta como autorización.
- No se requiere un endpoint nuevo para esta funcionalidad mientras el
  contrato descrito permanezca disponible. Si cambia la regla del período de
  anticipación, el valor se debe configurar/consolidar en Backend y documentar
  junto con la respuesta.

## Programación de vencimientos de obligaciones

### Estado actual en el frontend

- La sección **Programar vencimientos** está disponible en
  `/facturacion/programar-vencimientos`.
- `paginas/ProgramarVencimientos.tsx` consulta obligaciones activas con saldo
  desde el backend. Presenta proveedor, factura, orden, fecha de emisión,
  importe, saldo, condición y fecha de vencimiento registrada.
- La pantalla distingue una fecha calculada de una fecha autorizada manual.
  Calcula la vista previa con `catalogos.condicionesPagoFactura` y
  `sumarDias`; la fecha y condición definitivas se consideran guardadas solo
  tras validar la respuesta del PUT backend.
- La selección de condición contempla `CONTADO`, créditos a 15, 30, 45 y 60
  días, y `PERSONALIZADA`. Esta última requiere fecha manual. Los plazos
  ofrecidos corresponden a las reglas ya implementadas en el servicio backend;
  no se calcula un plazo comercial distinto.
- El formulario exige motivo para una programación manual y para modificar
  una obligación que ya tiene vencimiento. Comprueba factura/fecha de emisión,
  condición reconocida y fecha válida no anterior a la emisión. El usuario
  autenticado se envía como responsable.
- Después de guardar, la pantalla muestra la respuesta confirmada por backend,
  vuelve a consultar obligaciones e historial y permite actualizar ambos
  explícitamente. Si falla el refresco posterior al PUT, mantiene visible el
  valor confirmado y muestra un error de actualización, no una confirmación
  ficticia.
- El importe original y el saldo son de solo lectura y no se cambian al
  programar. La consulta utiliza los IDs canónicos del microservicio; la
  pantalla no usa facturas locales ni almacén `localStorage` como fuente de
  verdad para obligaciones o trazabilidad.

### Tipos y solicitud

Los tipos de transporte están en
`front/src/modulos/facturacion/tipos/index.ts`:

- `ObligacionVencimientoApi`: resumen de la factura/obligación, saldo,
  proveedor, emisión y condición/vencimiento actuales.
- `SolicitudProgramacionVencimiento`: datos enviados para calcular o autorizar
  el vencimiento.
- `VencimientoFacturaApi`: respuesta de programación y registro del historial.
- `TipoProgramacionVencimiento`: `CALCULADA` o `AUTORIZADA_MANUAL`.

El frontend envía a `PUT /api/facturas/{idFactura}/vencimiento`:

```json
{
  "condicionPago": "CREDITO_30",
  "usuarioResponsable": "Nombre del usuario",
  "motivo": "Reprogramación autorizada"
}
```

Para una fecha autorizada manualmente incluye `fechaVencimientoManual` en
formato `YYYY-MM-DD`; `motivo` es obligatorio para la fecha manual y cuando la
factura ya tenía vencimiento. `condicionPago` y `usuarioResponsable` son
obligatorios según `ProgramarVencimientoRequest`. No se envían importes,
proveedor, saldo ni un estado: el backend identifica la factura mediante el
`idFactura` de la ruta, valida sus datos persistidos y calcula/actualiza el
vencimiento.

La respuesta REST actual `VencimientoFacturaResponse` incluye:

```json
{
  "idHistorial": 17,
  "idFactura": 8,
  "numeroFactura": "FAC-008",
  "fechaEmision": "2026-11-20",
  "condicionPago": "CREDITO_30",
  "fechaVencimiento": "2026-12-20",
  "tipoProgramacion": "CALCULADA",
  "montoTotal": 1250.5,
  "saldoPendiente": 1250.5,
  "estadoFactura": "VALIDADA",
  "motivo": "Programación automática según condición CREDITO_30",
  "usuarioResponsable": "Nombre del usuario",
  "fechaCambio": "2026-11-29T12:00:00",
  "mensaje": "Vencimiento programado correctamente (CALCULADA)."
}
```

### Condiciones, relaciones y validaciones

- La obligación es una factura de proveedor identificada por `idFactura`;
  backend devuelve `idProveedor`, `razonSocialProveedor` e `idOrden` en el
  resumen de seguimiento. La factura aporta fecha de emisión, condición,
  vencimiento, importe y saldo.
- Las condiciones calculadas del backend son `CONTADO` (0 días),
  `CREDITO_15` (15), `CREDITO_30` (30), `CREDITO_45` (45) y `CREDITO_60` (60).
  `PERSONALIZADA` solo se admite junto a `fechaVencimientoManual` y se
  registra como `AUTORIZADA_MANUAL`; las demás condiciones se calculan y se
  registran como `CALCULADA`.
- Backend rechaza facturas sin fecha de emisión y facturas `ANULADA` o
  `SALDADA`; valida condición permitida, fecha de vencimiento igual o posterior
  a emisión y motivo requerido cuando se informa fecha manual o ya existía un
  vencimiento. El frontend repite validaciones de formulario para dar
  retroalimentación, pero backend sigue siendo la autoridad.
- No hay una regla de fecha futura: no se añade una restricción de ese tipo.
  Tampoco se modifica monto, saldo, estado financiero ni importe original.
- El servicio backend ya conserva en `historial_vencimiento_factura` la
  condición y fecha anteriores y nuevas, tipo de programación, motivo,
  responsable y fecha de cambio. El historial se asocia a la factura por
  `idFactura`.
- **Brecha del DTO actual:** `VencimientoFacturaResponse` no serializa
  `condicionPagoAnterior` ni `fechaVencimientoAnterior`, aunque la entidad de
  historial sí los persiste. El frontend muestra cada cambio con sus nuevos
  valores, tipo, motivo, responsable y fecha; para mostrar directamente
  valores anteriores, el backend debe agregar esos dos campos al DTO de
  respuesta y a su mapeo. No son campos actualmente devueltos por los GET/PUT.

### Endpoints y servicios

**Ya existentes en backend** (`ms-facturacion-matching`):

- `GET /api/facturas/vencimientos?estadoVencimiento=TODOS` devuelve el resumen
  de obligaciones para seguimiento; excluye facturas anuladas/saldadas y
  permite que el backend aplique el filtro de saldo/estado correspondiente.
- `PUT /api/facturas/{idFactura}/vencimiento` recibe
  `ProgramarVencimientoRequest`, valida y actualiza condición/vencimiento y
  persiste una entrada de historial en la misma operación transaccional.
- `GET /api/facturas/{idFactura}/vencimiento/historial` devuelve los registros
  persistidos, ordenados por fecha de cambio descendente.
- `FacturaVencimientoService` y `SeguimientoVencimientosService` implementan
  las reglas de cálculo, elegibilidad, validación e historial descritas arriba.

**Conexión implementada en frontend**:

- `servicios/api/endpoints.ts` centraliza el GET de obligaciones, PUT de
  programación y GET de historial.
- `servicios/vencimientosApi.ts` usa `http` compartido, valida la forma,
  fechas, identificadores y correspondencia de `idFactura` en las respuestas.
- `paginas/ProgramarVencimientos.tsx` gestiona carga, selección, vista previa,
  formulario, envío, confirmación, errores y actualización del historial.
- `paginas/ProgramarVencimientos.css` adapta la interfaz al estilo del módulo.
- `modulo.tsx` registra la sección de programación.
- `config/catalogos.ts` contiene también los plazos 45 y 60 días, ya permitidos
  por el servicio backend.

No se propone un endpoint nuevo para esta funcionalidad: los tres contratos
descritos existen en el backend y están conectados desde el frontend. Para
completar la visualización exacta del valor anterior, backend debe extender el
DTO de historial para incluir `condicionPagoAnterior` y
`fechaVencimientoAnterior`, con valores nulos cuando no exista estado anterior.
Las facturas deben tener IDs canónicos coincidentes entre frontend y backend;
los errores HTTP o de contrato se muestran sin inventar datos.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/ProgramarVencimientos.tsx`,
  `front/src/modulos/facturacion/paginas/ProgramarVencimientos.css` y
  `front/src/modulos/facturacion/servicios/vencimientosApi.ts`.
- Modificados: `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/config/catalogos.ts`, `front/src/servicios/api/endpoints.ts` y
  este documento.

## Consulta del historial de ajustes de obligaciones

### Estado actual en el frontend

- La sección **Historial de ajustes** se encuentra en
  `/facturacion/historial-ajustes-obligaciones`. Permite seleccionar una
  factura/obligación del catálogo local y consultar su historial backend.
- `paginas/HistorialAjustesObligaciones.tsx` muestra proveedor, factura,
  obligación, importe original, saldo disponible según permiso y una fila por
  cada nota. La fila relaciona la nota con su importe, estado, emisión, monto
  aplicado, fecha de aplicación, movimiento y saldo resultante cuando está
  autorizado.
- Cada nota y su movimiento se presenta una sola vez. La consulta del servicio
  valida IDs únicos, que cada movimiento pertenezca a la factura y a una nota
  aplicada, y que no existan movimientos huérfanos o repetidos. La UI asocia
  por `idNota` y ordena de más reciente a más antiguo por fecha de aplicación
  (o fecha de emisión si aún no existe movimiento).
- La pantalla es de solo lectura y no calcula saldos, edita notas ni agrega
  movimientos. Para notas `PENDIENTE` o `VALIDADA` muestra que aún no tienen
  movimiento aplicado; `APLICADA` muestra los datos del movimiento relacionado.
  Una respuesta con arrays vacíos se presenta como historial sin ajustes.
- El saldo actual y el saldo resultante de cada movimiento solo se muestran
  cuando `permisoVerSaldo` es `true` y el saldo actual no es nulo. La interfaz
  no deriva un saldo a partir de importes o movimientos.
- El servicio HTTP reenvía `X-Rol-Usuario` con el rol de la sesión, junto con
  el JWT mediante `Authorization`. Si falta el rol de sesión, no se consulta
  usando un permiso por defecto. Los errores HTTP, incluido `403`, se muestran
  sin reemplazar el resultado con datos locales.
- La selección depende de las facturas conocidas por `useCompras`; el backend
  recibe el ID canónico en la ruta y es la fuente de verdad del historial. Si
  los IDs locales no existen en el microservicio, el frontend presenta el
  error correspondiente. No se crea un almacén ni una lista paralela de
  movimientos.

### Tipos reutilizados y estructura de la respuesta

La implementación reutiliza los DTO frontend existentes en
`front/src/modulos/facturacion/tipos/index.ts`:

- `HistorialAjustesObligacionApi`: obligación, referencias, permiso y
  colecciones de notas y movimientos.
- `NotaAjusteObligacionApi`: nota vinculada, importe, fecha y estado
  (`PENDIENTE`, `VALIDADA`, `APLICADA` o `ANULADA`).
- `AplicacionNotaCreditoApi`: movimiento financiero confirmado.

No se declara un modelo de historial adicional. El GET existente
`GET /api/facturas/{idFactura}/historial-ajustes` devuelve un objeto con esta
forma:

```json
{
  "idFactura": 8,
  "numeroFactura": "FAC-008",
  "idOrden": 3,
  "idProveedor": 12,
  "razonSocialProveedor": "Proveedor S.A.",
  "fechaEmision": "2026-11-20",
  "fechaVencimiento": "2026-12-20",
  "moneda": "BOB",
  "estadoFactura": "AJUSTADA_PARCIAL",
  "montoOriginalFactura": 1250.5,
  "totalNotasAplicadas": 200.0,
  "totalNotasPendientesPorAplicar": 75.0,
  "saldoResultante": 1050.5,
  "permisoVerSaldo": true,
  "rolConsultante": "ENCARGADO_FACTURACION",
  "cantidadNotasTotal": 2,
  "cantidadMovimientosAplicados": 1,
  "notasCredito": [
    {
      "idNota": 22,
      "numeroNota": "NC-022",
      "idDevolucion": null,
      "fechaNota": "2026-11-28",
      "motivo": "Ajuste comercial",
      "monto": 200.0,
      "estado": "APLICADA",
      "aplicadaEnSaldo": true
    },
    {
      "idNota": 23,
      "numeroNota": "NC-023",
      "idDevolucion": 55,
      "fechaNota": "2026-11-29",
      "motivo": "Devolución parcial",
      "monto": 75.0,
      "estado": "VALIDADA",
      "aplicadaEnSaldo": false
    }
  ],
  "movimientosFinancieros": [
    {
      "idMovimiento": 103,
      "idFactura": 8,
      "numeroFactura": "FAC-008",
      "idNota": 22,
      "numeroNota": "NC-022",
      "saldoAnterior": 1250.5,
      "montoDescontado": 200.0,
      "saldoNuevo": 1050.5,
      "estadoFactura": "AJUSTADA_PARCIAL",
      "estadoNota": "APLICADA",
      "fechaAplicacion": "2026-11-29T22:50:00",
      "idempotente": false,
      "mensaje": "Movimiento registrado"
    }
  ]
}
```

La factura/obligación se identifica por `idFactura`; `idProveedor` y
`idOrden` dan contexto. Cada nota tiene `idNota` único e identifica su
movimiento mediante el mismo `idNota`. `idMovimiento` identifica el asiento
financiero. `numeroFactura` y `numeroNota` son referencias legibles, no claves
para la unión.

### Estados, importes, saldo y cronología

- `PENDIENTE` indica que la nota espera validación; `VALIDADA` está validada
  pero todavía no aplicada. En ambos casos `aplicadaEnSaldo` es `false` y la
  UI no muestra importe/fecha/ID de aplicación ni un saldo resultante
  calculado.
- `APLICADA` indica aplicación confirmada. La respuesta debe incluir su único
  movimiento, con `estadoNota: APLICADA`, `idNota`, `idFactura`,
  `montoDescontado`, `fechaAplicacion`, `idMovimiento` y `saldoNuevo`.
  `ANULADA` no cuenta como pendiente ni aplicada.
- `montoOriginalFactura` es el importe histórico y no cambia por presentar el
  historial. `monto` de la nota es el importe documentado; `montoDescontado`
  proviene exclusivamente del movimiento persistido. El frontend no infiere
  aplicación a partir de la diferencia entre importes.
- `saldoResultante` es la lectura actual del backend. `saldoNuevo` es el
  valor persistido en ese movimiento concreto; ambos solo se presentan si
  `permisoVerSaldo` lo autoriza. Un saldo nulo/no autorizado no se sustituye
  por una suma calculada en el cliente.
- Backend debe mantener cada movimiento vinculado a la nota y factura
  correctas y ordenar `movimientosFinancieros` por `fechaAplicacion`
  descendente. Notas y movimientos tienen listas independientes; el frontend
  los une por `idNota` y ordena una fila por nota usando la fecha de aplicación
  si existe, o la fecha de emisión en caso contrario. Las fechas individuales
  se conservan visibles para no ocultar la cronología de ambos eventos.
- Si no hay notas ni movimientos, backend devuelve el objeto de obligación con
  ambas listas vacías, contadores en cero y el saldo según permiso. No debe
  devolver una respuesta aceptada vacía para un ID de factura inexistente:
  actualmente el backend responde `404`.

### Permisos y responsabilidades de Backend

**Implementado actualmente en `HistorialAjustesService`:**

- Los roles con permiso de saldo son `ENCARGADO_FACTURACION`, `ADMIN`,
  `AUDITOR` y `TESORERIA`. `COMPRAS` y `ALMACEN` pueden consultar los
  documentos, pero no el saldo. El DTO informa `permisoVerSaldo`,
  `rolConsultante` y devuelve `saldoResultante: null` para esos roles.
- El servicio consolida las notas asociadas a la factura, totales por estado
  y movimientos persistidos. El endpoint de historial no crea ni modifica
  movimientos.
- `HistorialAjustesService` actualmente usa `ENCARGADO_FACTURACION` como
  valor por defecto si falta `X-Rol-Usuario`. El frontend ya envía el rol de
  sesión para no depender de ese fallback, pero un header controlado por el
  cliente no constituye autorización segura.

**Pendiente/recomendado para Backend:**

- Derivar el rol autorizado del principal/token autenticado y no confiar en
  `X-Rol-Usuario` recibido del navegador ni conceder el rol de facturación por
  defecto. Mantener el comportamiento de permiso documentado en el DTO, o
  exponer un error `403` para roles no autorizados.
- Para roles sin permiso de saldo, no incluir `saldoAnterior` ni `saldoNuevo`
  de movimientos en la respuesta (o devolverlos nulos según un contrato
  acordado). El frontend los oculta, pero el backend actualmente serializa
  estos campos dentro de `movimientosFinancieros`, por lo que la UI no puede
  protegerlos en la respuesta de red.
- Verificar que todas las notas y movimientos pertenezcan a la factura
  solicitada; devolver cada nota/movimiento una sola vez y mantener una
  restricción transaccional de un movimiento por nota.
- Conservar `saldoResultante` como valor autorizado de la obligación y
  `saldoNuevo` como saldo resultante de cada aplicación. No delegar al frontend
  el cálculo ni la autorización.
- El historial depende de las notas creadas/validadas y movimientos
  persistidos por el flujo de aplicación de notas de crédito. Una nota local
  del formulario no aparece hasta ser persistida en backend; una nota
  `VALIDADA` sin movimiento debe seguir figurando como pendiente de aplicación.

### Endpoints y archivos

**Contrato ya existente en backend:** `GET
/api/facturas/{idFactura}/historial-ajustes`; acepta opcionalmente
`X-Rol-Usuario` y devuelve `HistorialAjustesObligacionResponse`. No hace falta
crear otro endpoint para esta subtarea. El frontend envía además el JWT
`Authorization: Bearer ...` mediante el cliente HTTP común.

**Implementado en frontend:**

- `paginas/HistorialAjustesObligaciones.tsx` y
  `paginas/HistorialAjustesObligaciones.css`: selector, detalle de obligación,
  cronología de notas/movimientos, estados vacíos, carga, errores y
  representación del saldo condicionado por permiso.
- `servicios/aplicacionNotaCreditoApi.ts`: reutiliza
  `consultarHistorialAjustesObligacion` y su validación de relaciones y
  duplicados; ahora requiere el rol y envía el encabezado existente. También
  lo usan las consultas de la pantalla de aplicación.
- `servicios/api/clienteHttp.ts`: permite añadir encabezados a GET sin
  duplicar cliente HTTP ni alterar las solicitudes existentes.
- `paginas/AplicarNotasCredito.tsx`: pasa el rol de sesión al consultar o
  refrescar el mismo historial.
- `modulo.tsx`: registra la sección de solo lectura.
- `tipos/index.ts` y `endpoints.ts`: se reutilizan sin agregar tipos ni rutas,
  porque el DTO y el endpoint ya estaban definidos.
- Este documento: agrega el contrato, permisos y responsabilidades indicadas.

## Dashboard de control de facturación — KPI-06

### Estado actual y definición del KPI

- El backend ya implementa `DashboardFacturacionController`,
  `DashboardFacturacionService` y el DTO `DashboardKpi06Response`. El frontend
  no tenía una pantalla ni un cliente API para este KPI.
- **KPI-06: Porcentaje de facturas conciliadas correctamente.** La fórmula
  implementada por Backend es
  `(facturasConciliadasCorrectamente / totalFacturasEvaluadas) * 100`,
  redondeada a dos decimales (`HALF_UP`). Se considera conforme una evaluación
  cuyo resultado sea `APROBADA`, `VALIDADA` o `CONFORME`; las demás se
  clasifican como observadas.
- Si no hay facturas evaluadas, backend devuelve porcentaje `0.00`, pero usa
  `semaforo: SIN_DATOS` e interpretación de ausencia de resultados. El
  frontend muestra **Sin datos**, no un KPI del 0 % sobre denominador cero.
- Backend también devuelve meta del 95 % y semáforo: verde desde 95 %,
  amarillo desde 85 % y menor a 95 %, rojo bajo 85 %. Estos umbrales no se
  recalculan en frontend.

### Selección de evaluaciones y filtros

- `fechaDesde`, `fechaHasta` y `fechaCorte` son fechas ISO `YYYY-MM-DD`.
  La pantalla envía las tres fechas en cada consulta; el filtro de proveedor
  opcional del backend no se expone en esta vista.
- El frontend inicia el período desde el primer día del mes hasta hoy y usa
  hoy como fecha de corte. Al cambiar una fecha, vuelve a pedir el KPI
  consolidado y su detalle. La UI presenta los filtros retornados por backend,
  el período y el corte.
- Backend toma evaluaciones de matching con `fechaValidacion` hasta el final
  de `fechaCorte`, ordenadas por `idFactura`, versión descendente, intento
  descendente e ID de validación descendente. Conserva una sola evaluación
  más reciente por factura; recién entonces filtra por el período sobre la
  fecha de esa evaluación. Excluye facturas anuladas.
- El detalle consolida la evaluación vigente; frontend valida que los
  identificadores de factura y evaluación no se repitan, que las filas
  correspondan al período/corte y que sus totales concuerden con el resumen.
  No vuelve a calcular el KPI ni intenta reconstruir evaluaciones antiguas.

### Integración implementada en frontend

- `paginas/DashboardFacturacion.tsx` ofrece selección de período y corte,
  consulta, actualización manual, estados de carga/error/ausencia de datos,
  KPI consolidado y apertura del detalle asociado.
- `paginas/DashboardFacturacion.css` presenta el dashboard con las tarjetas,
  controles y tabla adaptables usados por los demás dashboards.
- `servicios/dashboardFacturacionApi.ts` consulta y valida la respuesta
  consolidada, confirma que KPI y detalle pertenecen a los mismos filtros y
  rechaza facturas/evaluaciones duplicadas o datos incompletos.
- `tipos/index.ts` agrega `DashboardKpi06Api`,
  `FacturaEvaluadaKpi06Api` y `SemaforoKpi06`.
- `servicios/api/endpoints.ts` agrega la ruta de KPI-06; `modulo.tsx` registra
  la vista en `/facturacion/dashboard-control-facturacion`.
- La pantalla envía el JWT mediante el cliente HTTP común y el rol de la
  sesión en `X-Rol-Usuario`. No contiene muestras de datos ni solicita otro
  endpoint para el detalle: despliega `detalleFacturas` de la misma respuesta
  consolidada para mantener exactamente el período y corte del KPI.
- Un `403` se muestra como falta de permiso. La pantalla no codifica una lista
  propia de roles permitidos: consulta al backend y respeta su respuesta.

### Contrato existente

El endpoint ya implementado es:

```text
GET /api/dashboard/facturacion/kpi-06
    ?fechaDesde=2026-11-01
    &fechaHasta=2026-11-29
    &fechaCorte=2026-11-29
    [ &idProveedor=12 ]
X-Rol-Usuario: <rol de la sesión>
Authorization: Bearer <JWT de sesión>
```

`fechaDesde`, `fechaHasta`, `fechaCorte` e `idProveedor` son opcionales en el
controller backend. Frontend envía los tres primeros y omite `idProveedor`.
El endpoint responde un solo objeto `DashboardKpi06Response`, que contiene
tanto el resumen como el detalle:

```json
{
  "codigoKpi": "KPI-06",
  "nombreKpi": "Porcentaje de facturas conciliadas correctamente",
  "unidadMedida": "%",
  "fechaDesde": "2026-11-01",
  "fechaHasta": "2026-11-29",
  "fechaCorte": "2026-11-29",
  "rolConsultante": "RESPONSABLE_FINANCIERO",
  "porcentajeConciliadas": 80.00,
  "metaPorcentaje": 95.00,
  "cumpleMeta": false,
  "semaforo": "ROJO",
  "interpretacion": "Alto nivel de inconsistencias en las facturas (< 85%); requiere revisión operativa.",
  "totalFacturasEvaluadas": 5,
  "facturasConciliadasCorrectamente": 4,
  "facturasConDiferencias": 1,
  "evaluacionesHistoricasDescartadasPorVigencia": 2,
  "detalleFacturas": [
    {
      "idFactura": 8,
      "numeroFactura": "FAC-008",
      "idOrden": 3,
      "idProveedor": 12,
      "razonSocialProveedor": "Proveedor S.A.",
      "fechaEmision": "2026-11-20",
      "montoTotal": 1250.5,
      "idValidacionVigente": 90,
      "versionVigente": 2,
      "fechaEvaluacionVigente": "2026-11-29T11:50:00",
      "estadoMatching": "CONFORME",
      "conciliadaCorrectamente": true,
      "detalleDiferencia": "Sin diferencias"
    }
  ]
}
```

Los otros elementos de `detalleFacturas` siguen la misma estructura. El
frontend presenta la factura/proveedor, el resultado y estado de conciliación,
fecha de evaluación, `idValidacionVigente` y versión. No hay un endpoint de
detalle separado actualmente ni hace falta para esta vista.

### Permisos y dependencias de Backend

- `DashboardFacturacionService` permite actualmente
  `RESPONSABLE_FINANCIERO`, `ENCARGADO_FACTURACION`, `ADMIN`, `AUDITOR` y
  `TESORERIA`; para otros roles responde `403`. Frontend pasa el rol recibido
  en la sesión y presenta el rechazo sin mostrar datos previos como si fueran
  actuales.
- **Brecha de seguridad existente:** el servicio usa
  `RESPONSABLE_FINANCIERO` como rol por defecto cuando no se recibe
  `X-Rol-Usuario`. El frontend requiere un rol de sesión y lo envía, pero el
  header es controlado por el cliente. Backend debe derivar el rol autorizado
  del JWT/principal y no confiar en el valor del header ni conceder permisos
  financieros por defecto.
- El resumen y el detalle se deben calcular en una única lectura coherente.
  Backend es responsable de elegir la evaluación vigente al corte,
  deduplicar por `idFactura`, filtrar el período, definir clasificación y
  porcentaje, y devolver totales, semáforo, interpretación y desglose de esa
  misma selección.
- Si no hay resultados, devolver `SIN_DATOS`, total y desglose vacíos. Errores
  de autorización deben ser `403`; fechas incompatibles deben informarse como
  error de validación, no como un KPI parcial o simulado.

### Archivos de esta funcionalidad

- Creados: `front/src/modulos/facturacion/paginas/DashboardFacturacion.tsx`,
  `front/src/modulos/facturacion/paginas/DashboardFacturacion.css` y
  `front/src/modulos/facturacion/servicios/dashboardFacturacionApi.ts`.
- Modificados: `front/src/modulos/facturacion/tipos/index.ts`,
  `front/src/modulos/facturacion/modulo.tsx`,
  `front/src/servicios/api/endpoints.ts` y este documento.
