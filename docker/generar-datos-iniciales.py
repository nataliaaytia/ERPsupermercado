"""
Genera los datos iniciales de cada base de datos a partir de los JSON de
docker/semillas, para que los IDs coincidan entre servicios.

    python3 docker/generar-datos-iniciales.py

Crea:
    docker/proveedores/datos-iniciales.sql
    docker/cotizaciones/datos-iniciales.sql
    docker/ordenes/datos-iniciales.sql
    docker/recepcion/datos-iniciales.sql

Cada script se ejecuta al iniciar su microservicio (después de que Hibernate
crea las tablas) y es idempotente: no duplica registros si ya existen.
"""
import json
import subprocess
from datetime import date
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
DATA = Path(__file__).resolve().parent / "semillas"
DOCKER = Path(__file__).resolve().parent
REFERENCIA = date(2026, 11, 21)  # las fechas de las semillas están escritas respecto a este día


def cargar(nombre):
    return json.loads((DATA / nombre).read_text(encoding="utf-8"))


def texto(valor):
    if valor is None:
        return "NULL"
    return "'" + str(valor).replace("'", "''") + "'"


def fecha(iso):
    """Fecha relativa a hoy (las fechas del JSON están escritas respecto a REFERENCIA)."""
    dias = (date.fromisoformat(iso[:10]) - REFERENCIA).days
    return f"CURRENT_DATE + {dias}" if dias >= 0 else f"CURRENT_DATE - {-dias}"


def fecha_hora(iso):
    hora = iso[11:19] if len(iso) > 10 else "12:00:00"
    return f"({fecha(iso)} + TIME '{hora}')"


def bcrypt(contrasena):
    salida = subprocess.run(
        ["htpasswd", "-bnBC", "10", "", contrasena], capture_output=True, text=True, check=True
    ).stdout
    return salida.strip().lstrip(":")


def secuencias(tablas):
    lineas = ["", "-- Las secuencias continúan después de los IDs insertados."]
    for tabla, columna in tablas:
        lineas.append(
            f"SELECT setval(pg_get_serial_sequence('{tabla}', '{columna}'), "
            f"(SELECT COALESCE(MAX({columna}), 1) FROM {tabla}));"
        )
    return lineas


def guardar(servicio, lineas):
    destino = DOCKER / servicio / "datos-iniciales.sql"
    destino.parent.mkdir(parents=True, exist_ok=True)
    cabecera = [
        "-- Generado por docker/generar-datos-iniciales.py. No editar a mano.",
        "-- Se ejecuta al iniciar el microservicio (después de que Hibernate crea las tablas).",
        "-- Es idempotente: si los registros ya existen, no se duplican.",
        "",
    ]
    destino.write_text("\n".join(cabecera + lineas) + "\n", encoding="utf-8")
    print(f"Generado {destino.relative_to(RAIZ)}")


productos = cargar("productos.json")
proveedores = cargar("proveedores.json")
usuarios = cargar("usuarios.json")
requisiciones = cargar("requisiciones.json")
solicitudes = cargar("solicitudesCotizacion.json")
ofertas = cargar("ofertas.json")
ordenes = cargar("ordenesCompra.json")
recepciones = cargar("recepciones.json")

ROLES = {"Responsable de Facturación/Pagos": "Responsable de Facturación"}

# ---------------------------------------------------------------- proveedores
lineas = []
precios = {}
for proveedor in proveedores:
    for item in proveedor["catalogo"]:
        precios[item["idProducto"]] = min(precios.get(item["idProducto"], 10**9), item["precioPactado"])

for p in productos:
    lineas.append(
        "INSERT INTO productos (id_producto, codigo_sku, descripcion, categoria, unidad, precio_referencial, estado) "
        f"VALUES ({p['idProducto']}, {texto(p['sku'])}, {texto(p['nombre'])}, {texto(p['categoria'])}, "
        f"{texto(p['unidadMedida'])}, {precios.get(p['idProducto'], 0)}, 'Activo') ON CONFLICT (id_producto) DO NOTHING;"
    )
lineas.append("")
id_catalogo = 0
id_documento = 0
for pr in proveedores:
    # Los proveedores activos se dejan validados para poder invitarlos a cotizar.
    validado = "true" if pr["estado"] == "Activo" else "false"
    lineas.append(
        "INSERT INTO proveedores (id_proveedor, nit_ruc, razon_social, direccion, telefono, correo, estado, validado, "
        "fecha_validacion, fecha_creacion) "
        f"VALUES ({pr['idProveedor']}, {texto(pr['nitRuc'])}, {texto(pr['razonSocial'])}, {texto(pr['direccion'])}, "
        f"{texto(pr['telefono'])}, {texto(pr['correo'])}, {texto(pr['estado'])}, {validado}, NOW(), NOW()) "
        "ON CONFLICT (id_proveedor) DO NOTHING;"
    )
    for item in pr["catalogo"]:
        id_catalogo += 1
        lineas.append(
            "INSERT INTO catalogo_comercial (id_catalogo, id_proveedor, id_producto, fecha_inicio, fecha_fin, condiciones, archivo, precio) "
            f"VALUES ({id_catalogo}, {pr['idProveedor']}, {item['idProducto']}, CURRENT_DATE - 30, CURRENT_DATE + 365, "
            f"{texto('Entrega: ' + item['tiempoEntregaEstimado'])}, 'catalogo.pdf', {item['precioPactado']}) "
            "ON CONFLICT (id_catalogo) DO NOTHING;"
        )
    for doc in pr["documentos"]:
        id_documento += 1
        lineas.append(
            "INSERT INTO documentos_proveedor (id_documento, id_proveedor, tipo_documento, numero_documento, fecha_vencimiento, archivo) "
            f"VALUES ({id_documento}, {pr['idProveedor']}, {texto(doc['tipoDocumento'])}, {texto(doc['numeroDocumento'])}, "
            f"{fecha(doc['fechaVencimiento'])}, {texto(doc['archivo'])}) ON CONFLICT (id_documento) DO NOTHING;"
        )
lineas.append("")
for u in usuarios:
    lineas.append(
        "INSERT INTO usuarios (id_usuario, username, password, rol, estado, fecha_creacion) "
        f"VALUES ({u['idUsuario']}, {texto(u['usuario'])}, {texto(bcrypt(u['contrasena']))}, "
        f"{texto(ROLES.get(u['rol'], u['rol']))}, 'Activo', NOW()) ON CONFLICT (id_usuario) DO NOTHING;"
    )
lineas += secuencias([
    ("productos", "id_producto"),
    ("proveedores", "id_proveedor"),
    ("catalogo_comercial", "id_catalogo"),
    ("documentos_proveedor", "id_documento"),
    ("usuarios", "id_usuario"),
])
guardar("proveedores", lineas)

# -------------------------------------------------------------- cotizaciones
lineas = []
id_detalle_req = 0
cantidades = {}  # (idRequisicion, idProducto) -> cantidad
for r in requisiciones:
    lineas.append(
        "INSERT INTO requisiciones (id_requisicion, fecha, prioridad, estado, solicitante, observacion, origen) "
        f"VALUES ({r['idRequisicion']}, {fecha(r['fecha'])}, {texto(r['prioridad'].upper())}, {texto(r['estado'].upper())}, "
        f"{texto(r['solicitante'])}, {texto(r['observacion'])}, 'MANUAL') ON CONFLICT (id_requisicion) DO NOTHING;"
    )
    for d in r["detalles"]:
        id_detalle_req += 1
        cantidades[(r["idRequisicion"], d["producto"]["idProducto"])] = d["cantidad"]
        lineas.append(
            "INSERT INTO detalles_requisicion (id_detalle, id_requisicion, producto_id, cantidad, observacion) "
            f"VALUES ({id_detalle_req}, {r['idRequisicion']}, {d['producto']['idProducto']}, {d['cantidad']}, "
            f"{texto(d['observacion'])}) ON CONFLICT (id_detalle) DO NOTHING;"
        )
lineas.append("")
id_seleccion = 0
requisicion_de = {}
for s in solicitudes:
    requisicion_de[s["idSolicitud"]] = s["requisicion"]
    # Las solicitudes cerradas guardan su fecha de cierre (el dashboard KPI-02 la usa).
    cierre = fecha(s["fechaLimite"]) if s["estado"].upper() == "CERRADA" else "NULL"
    lineas.append(
        "INSERT INTO solicitudes_cotizacion (id_solicitud, fecha, fecha_limite, estado, id_requisicion, fecha_cierre) "
        f"VALUES ({s['idSolicitud']}, {fecha(s['fecha'])}, {fecha(s['fechaLimite'])}, {texto(s['estado'].upper())}, "
        f"{s['requisicion']}, {cierre}) ON CONFLICT (id_solicitud) DO NOTHING;"
    )
    for id_proveedor in s["proveedoresIds"]:
        id_seleccion += 1
        lineas.append(
            "INSERT INTO solicitudes_proveedores (id_seleccion, id_solicitud, proveedor_id) "
            f"VALUES ({id_seleccion}, {s['idSolicitud']}, {id_proveedor}) ON CONFLICT (id_seleccion) DO NOTHING;"
        )
lineas.append("")
id_detalle_oferta = 0
for o in ofertas:
    lineas.append(
        "INSERT INTO ofertas_proveedor (id_oferta, proveedor_id, id_solicitud, fecha, validez, estado) "
        f"VALUES ({o['idOferta']}, {o['proveedor']['idProveedor']}, {o['solicitud']}, {fecha(o['fecha'])}, "
        f"{fecha(o['validez'])}, {texto(o['estado'].upper())}) ON CONFLICT (id_oferta) DO NOTHING;"
    )
    for d in o["detalles"]:
        id_detalle_oferta += 1
        cantidad = cantidades[(requisicion_de[o["solicitud"]], d["producto"]["idProducto"])]
        lineas.append(
            "INSERT INTO detalles_oferta (id_detalle, id_oferta, producto_id, cantidad, precio, plazo_entrega) "
            f"VALUES ({id_detalle_oferta}, {o['idOferta']}, {d['producto']['idProducto']}, {cantidad}, {d['precio']}, "
            f"{d['plazoEntrega']}) ON CONFLICT (id_detalle) DO NOTHING;"
        )
lineas += secuencias([
    ("requisiciones", "id_requisicion"),
    ("detalles_requisicion", "id_detalle"),
    ("solicitudes_cotizacion", "id_solicitud"),
    ("solicitudes_proveedores", "id_seleccion"),
    ("ofertas_proveedor", "id_oferta"),
    ("detalles_oferta", "id_detalle"),
])
guardar("cotizaciones", lineas)

# ------------------------------------------------------------------- órdenes
# En el backend el precio de la orden es el de la oferta (sin descuento),
# y el estado "Confirmada" del front se llama ACEPTADA_PROVEEDOR.
ESTADOS_ORDEN = {
    "Borrador": "BORRADOR",
    "Pendiente de aprobación": "PENDIENTE_APROBACION",
    "Aprobada": "APROBADA",
    "Enviada": "ENVIADA",
    "Confirmada": "ACEPTADA_PROVEEDOR",
    "Rechazada": "RECHAZADA_PROVEEDOR",
    "Anulada": "ANULADA",
    "Cerrada": "CERRADA",
}
oferta_por_id = {o["idOferta"]: o for o in ofertas}
lineas = []
id_detalle_oc = 0
id_compromiso = 0
id_historial = 0
id_respuesta = 0
for oc in ordenes:
    oferta = oferta_por_id[oc["idOfertaOrigen"]]
    detalles = []
    for d in oc["detalles"]:
        precio = next(x["precio"] for x in oferta["detalles"] if x["producto"]["idProducto"] == d["producto"]["idProducto"])
        detalles.append((d["producto"]["idProducto"], d["cantidad"], precio, round(precio * d["cantidad"], 2), d.get("compromisos", [])))
    total = round(sum(x[3] for x in detalles), 2)
    logistica = oc.get("condicionesLogisticas") or {}
    lineas.append(
        "INSERT INTO orden_compra (id_orden, id_oferta, proveedor_id, numero, fecha, estado, total, observacion, "
        "destino_entrega, horario_entrega, responsable_entrega, aprobado_por, fecha_aprobacion) "
        f"VALUES ({oc['idOrden']}, {oc['idOfertaOrigen']}, {oferta['proveedor']['idProveedor']}, {texto(oc['numero'])}, "
        f"{fecha(oc['fecha'])}, {texto(ESTADOS_ORDEN[oc['estado']])}, {total}, {texto(oc['observacion'])}, "
        f"{texto(logistica.get('destino'))}, {texto(logistica.get('horario'))}, {texto(logistica.get('responsableEntrega'))}, "
        f"'jefe', {fecha_hora(oc['fecha'])}) ON CONFLICT (id_orden) DO NOTHING;"
    )
    for producto, cantidad, precio, subtotal, compromisos in detalles:
        id_detalle_oc += 1
        lineas.append(
            "INSERT INTO detalle_orden_compra (id_detalle, id_orden, producto_id, cantidad, precio, subtotal) "
            f"VALUES ({id_detalle_oc}, {oc['idOrden']}, {producto}, {cantidad}, {precio}, {subtotal}) "
            "ON CONFLICT (id_detalle) DO NOTHING;"
        )
        # Compromisos de entrega de la línea (el dashboard KPI-01/KPI-03 los usa).
        for c in compromisos:
            id_compromiso += 1
            lineas.append(
                "INSERT INTO compromiso_entrega (id_compromiso, id_detalle, fecha_entrega, cantidad, estado, observacion) "
                f"VALUES ({id_compromiso}, {id_detalle_oc}, {fecha(c['fechaEntrega'])}, {c['cantidad']}, "
                f"{texto(c['estado'].upper())}, {texto(c.get('observacion'))}) ON CONFLICT (id_compromiso) DO NOTHING;"
            )
    for h in oc.get("historialEstados", []):
        id_historial += 1
        lineas.append(
            "INSERT INTO historial_estado_orden_compra (id_historial, id_orden, estado_anterior, estado_nuevo, responsable, "
            "fecha_cambio, observacion) "
            f"VALUES ({id_historial}, {oc['idOrden']}, {texto(ESTADOS_ORDEN.get(h['estadoAnterior']))}, "
            f"{texto(ESTADOS_ORDEN[h['estadoNuevo']])}, {texto(h['usuario'])}, {fecha_hora(h['fecha'])}, "
            f"{texto(h['observacion'])}) ON CONFLICT (id_historial) DO NOTHING;"
        )
    respuesta = oc.get("respuestaProveedor")
    if respuesta:
        id_respuesta += 1
        lineas.append(
            "INSERT INTO respuesta_proveedor_orden_compra (id_respuesta, id_orden, respuesta, referencia, origen, observacion, "
            "fecha_respuesta) "
            f"VALUES ({id_respuesta}, {oc['idOrden']}, "
            f"{texto('ACEPTADA' if respuesta['estado'] == 'Confirmada' else 'RECHAZADA')}, {texto(respuesta['referencia'])}, "
            f"'CORREO', {texto(respuesta['observacion'])}, {fecha_hora(respuesta['fecha'])}) "
            "ON CONFLICT (id_respuesta) DO NOTHING;"
        )
lineas += secuencias([
    ("orden_compra", "id_orden"),
    ("detalle_orden_compra", "id_detalle"),
    ("compromiso_entrega", "id_compromiso"),
    ("historial_estado_orden_compra", "id_historial"),
    ("respuesta_proveedor_orden_compra", "id_respuesta"),
])
guardar("ordenes", lineas)

# ----------------------------------------------------------------- recepción
# idDetalleOrden del front → producto de la orden (el backend trabaja por producto).
producto_de_detalle = {
    (oc["idOrden"], d["idDetalle"]): d["producto"]["idProducto"] for oc in ordenes for d in oc["detalles"]
}
validadas = {v["idRecepcion"] for v in recepciones["recepcionesValidadas"]}
inspeccionadas = {
    (i["idRecepcion"], d["idDetalleOrden"]): d
    for i in recepciones["inspeccionesCalidad"]
    for d in i["detalles"]
}
lineas = []
id_detalle_rec = 0
id_inspeccion = 0
for r in recepciones["recepcionesRegistradas"]:
    estado = "AUTORIZADA" if r["idRecepcion"] in validadas else "PENDIENTE_INSPECCION"
    lineas.append(
        "INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) "
        f"VALUES ({r['idRecepcion']}, {r['idOrden']}, {fecha(r['fecha'])}, 'Almacén central', {texto(estado)}, "
        f"'Entrega parcial', {texto(r['documento'].upper())}) ON CONFLICT (id_recepcion) DO NOTHING;"
    )
    for d in r["detalles"]:
        id_detalle_rec += 1
        inspeccion = inspeccionadas.get((r["idRecepcion"], d["idDetalleOrden"]))
        aceptada = inspeccion["cantidadConforme"] if inspeccion else 0
        motivo = inspeccion.get("motivoRechazo") if inspeccion else None
        lineas.append(
            "INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) "
            f"VALUES ({id_detalle_rec}, {r['idRecepcion']}, {producto_de_detalle[(r['idOrden'], d['idDetalleOrden'])]}, "
            f"{d['cantidadRecibida']}, {aceptada}, {texto(motivo)}) ON CONFLICT (id_detalle) DO NOTHING;"
        )
        if inspeccion:
            id_inspeccion += 1
            resultado = "CONFORME" if inspeccion["cantidadRechazada"] == 0 else "CONFORME_PARCIAL"
            lineas.append(
                "INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) "
                f"VALUES ({id_inspeccion}, {id_detalle_rec}, {fecha(r['fecha'])}, {texto(resultado)}, "
                "'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;"
            )
# Movimientos de abastecimiento: los registra la autorización de cada recepción
# (el dashboard KPI-01/KPI-03 los usa). Fecha = fecha de la recepción.
id_movimiento = 0
for r in recepciones["recepcionesRegistradas"]:
    if r["idRecepcion"] not in validadas:
        continue
    for d in r["detalles"]:
        inspeccion = inspeccionadas.get((r["idRecepcion"], d["idDetalleOrden"]))
        id_movimiento += 1
        lineas.append(
            "INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) "
            f"VALUES ({id_movimiento}, {r['idRecepcion']}, {r['idOrden']}, "
            f"{producto_de_detalle[(r['idOrden'], d['idDetalleOrden'])]}, {fecha(r['fecha'])}, "
            f"{inspeccion['cantidadConforme'] if inspeccion else 0}) ON CONFLICT (id_movimiento) DO NOTHING;"
        )
lineas += secuencias([
    ("movimiento_recepcion_abastecimiento", "id_movimiento"),
    ("recepcion", "id_recepcion"),
    ("detalle_recepcion", "id_detalle"),
    ("inspeccion_calidad", "id_inspeccion"),
])
guardar("recepcion", lineas)

# --------------------------------------------------------------- facturación
# Facturas de ejemplo coherentes con las órdenes y recepciones de arriba:
# borradores, remitidas (con su copia de remisión), resultados de matching,
# notas de crédito (pendiente, validada y aplicada) y vencimientos.
facturas = cargar("facturas.json")
proveedor_por_id = {p["idProveedor"]: p for p in proveedores}

# Mismo orden de ids que detalle_orden_compra.
lineas_orden = {}
contador = 0
for oc in ordenes:
    oferta = oferta_por_id[oc["idOfertaOrigen"]]
    for posicion, d in enumerate(oc["detalles"], start=1):
        contador += 1
        precio = next(x["precio"] for x in oferta["detalles"] if x["producto"]["idProducto"] == d["producto"]["idProducto"])
        lineas_orden[(oc["numero"], posicion)] = {
            "id": contador, "producto": d["producto"]["idProducto"], "descripcion": d["producto"]["descripcion"], "precio": precio,
        }
orden_por_numero = {oc["numero"]: oc for oc in ordenes}


def dinero(valor):
    return f"{valor:.2f}"


def json_texto(expresion):
    return f"({expresion})::text"


lineas = []
id_detalle_fac = id_remision = id_validacion = id_nota = id_movimiento = id_historial_venc = 0
for id_factura, f in enumerate(facturas, start=1):
    oc = orden_por_numero[f["orden"]]
    oferta = oferta_por_id[oc["idOfertaOrigen"]]
    prov = proveedor_por_id[oferta["proveedor"]["idProveedor"]]
    detalles_fac = []
    for l in f["lineas"]:
        ref = lineas_orden[(f["orden"], l["linea"])]
        precio = l.get("precio", ref["precio"])
        detalles_fac.append({**ref, "cantidad": l["cantidad"], "precioFactura": precio, "subtotal": round(precio * l["cantidad"], 2)})
    total = round(sum(d["subtotal"] for d in detalles_fac), 2)
    declarado = f.get("declarado", total)
    aplicado = sum(n["monto"] for n in f.get("notas", []) if n["estado"] == "APLICADA")
    saldo = round(total - aplicado, 2)
    venc = fecha(f["vencimiento"]["fecha"]) if f.get("vencimiento") else "NULL"
    estado = f["estado"]
    if aplicado and estado == "REGISTRADA":
        estado_final = "AJUSTADA_PARCIAL"
    else:
        estado_final = estado
    lineas.append(
        "INSERT INTO factura_proveedor (id_factura, id_orden, id_proveedor, numero, nit_proveedor, razon_social_proveedor, "
        "fecha_emision, fecha_registro, condicion_pago, moneda, monto_total, monto_declarado, saldo_pendiente, estado, version, "
        "fecha_vencimiento) "
        f"VALUES ({id_factura}, {oc['idOrden']}, {prov['idProveedor']}, {texto(f['numero'])}, {texto(prov['nitRuc'])}, "
        f"{texto(prov['razonSocial'])}, {fecha(f['fechaEmision'])}, {fecha_hora(f['fechaEmision'] + 'T15:00:00')}, "
        f"{texto(f['condicionPago'])}, 'BOB', {dinero(total)}, {dinero(declarado)}, {dinero(saldo)}, {texto(estado_final)}, 1, "
        f"{venc}) ON CONFLICT (id_factura) DO NOTHING;"
    )
    for d in detalles_fac:
        id_detalle_fac += 1
        lineas.append(
            "INSERT INTO detalle_factura (id_detalle, id_factura, id_detalle_orden, id_producto, descripcion, cantidad, precio, "
            "descuento, impuesto_adicional, subtotal) "
            f"VALUES ({id_detalle_fac}, {id_factura}, {d['id']}, {d['producto']}, {texto(d['descripcion'])}, {d['cantidad']}, "
            f"{dinero(d['precioFactura'])}, 0, 0, {dinero(d['subtotal'])}) ON CONFLICT (id_detalle) DO NOTHING;"
        )

    if f["estado"] == "REGISTRADA":
        # Copia de la versión remitida (la misma forma que guarda la remisión real).
        detalles_json = ", ".join(
            "json_build_object('idDetalleOrden', {0}, 'idProducto', {1}, 'descripcion', {2}, 'cantidad', {3}, "
            "'precioUnitario', {4}, 'descuento', 0, 'impuestoAdicional', 0, 'subtotal', {5})".format(
                d["id"], d["producto"], texto(d["descripcion"]), d["cantidad"], dinero(d["precioFactura"]), dinero(d["subtotal"]))
            for d in detalles_fac
        )
        contenido = (
            f"json_build_object('idFactura', {id_factura}, 'numeroFactura', {texto(f['numero'])}, 'version', 1, "
            f"'estado', 'REGISTRADA', 'fechaEmision', {json_texto(fecha(f['fechaEmision']))}, "
            f"'fechaRegistro', to_char({fecha_hora(f['fechaEmision'] + 'T15:00:00')}, 'YYYY-MM-DD\"T\"HH24:MI:SS'), "
            f"'condicionPago', {texto(f['condicionPago'])}, 'moneda', 'BOB', 'total', {dinero(total)}, "
            f"'totalDeclarado', {dinero(declarado)}, "
            f"'proveedor', json_build_object('idProveedor', {prov['idProveedor']}, 'nit', {texto(prov['nitRuc'])}, "
            f"'razonSocial', {texto(prov['razonSocial'])}), "
            f"'orden', json_build_object('idOrden', {oc['idOrden']}, 'numero', {texto(oc['numero'])}), "
            f"'detalles', json_build_array({detalles_json}))::text"
        )
        id_remision += 1
        lineas.append(
            "INSERT INTO remision_matching (id_remision, id_factura, version_factura, fecha_remision, contenido) "
            f"VALUES ({id_remision}, {id_factura}, 1, {fecha_hora(f['fechaEmision'] + 'T16:00:00')}, {contenido}) "
            "ON CONFLICT (id_remision) DO NOTHING;"
        )

    if f.get("matching"):
        m = f["matching"]
        total_orden = round(sum(d["precio"] * d["cantidad"] for d in detalles_fac), 2)
        id_validacion += 1
        lineas.append(
            "INSERT INTO validacion_matching (id_validacion, id_factura, id_orden, fecha_validacion, version_factura, intento, "
            "total_orden, total_facturado, resultado, observacion, responsable) "
            f"VALUES ({id_validacion}, {id_factura}, {oc['idOrden']}, {fecha_hora(m['fecha'] + 'T10:00:00')}, 1, 1, "
            f"{dinero(total_orden)}, {dinero(total)}, {texto(m['resultado'])}, {texto(m.get('observacion'))}, 'Analista de compras') "
            "ON CONFLICT (id_validacion) DO NOTHING;"
        )

    if f.get("vencimiento"):
        id_historial_venc += 1
        lineas.append(
            "INSERT INTO historial_vencimiento_factura (id_historial, id_factura, condicion_pago_anterior, condicion_pago_nueva, "
            "fecha_vencimiento_anterior, fecha_vencimiento_nueva, tipo_programacion, motivo, usuario_responsable, fecha_cambio) "
            f"VALUES ({id_historial_venc}, {id_factura}, NULL, {texto(f['condicionPago'])}, NULL, {venc}, 'CALCULADA', "
            f"'Programación automática según la condición de pago', 'facturacion', {fecha_hora(f['fechaEmision'] + 'T17:00:00')}) "
            "ON CONFLICT (id_historial) DO NOTHING;"
        )

    saldo_actual = total
    for n in f.get("notas", []):
        id_nota += 1
        lineas.append(
            "INSERT INTO nota_credito (id_nota, id_factura, id_proveedor, id_devolucion, numero, fecha, motivo, monto, estado) "
            f"VALUES ({id_nota}, {id_factura}, {prov['idProveedor']}, NULL, {texto(n['numero'])}, {fecha(n['fecha'])}, "
            f"{texto(n['motivo'])}, {dinero(n['monto'])}, {texto(n['estado'])}) ON CONFLICT (id_nota) DO NOTHING;"
        )
        if n["estado"] == "APLICADA":
            id_movimiento += 1
            nuevo = round(saldo_actual - n["monto"], 2)
            lineas.append(
                "INSERT INTO movimiento_ajuste_saldo (id_movimiento, id_factura, id_nota, clave_idempotencia, saldo_anterior, "
                "monto_descontado, saldo_nuevo, fecha_aplicacion, usuario_responsable, observacion) "
                f"VALUES ({id_movimiento}, {id_factura}, {id_nota}, {texto('semilla-nota-' + str(id_nota))}, {dinero(saldo_actual)}, "
                f"{dinero(n['monto'])}, {dinero(nuevo)}, {fecha_hora(n['fecha'] + 'T11:00:00')}, 'facturacion', "
                "'Aplicación de nota de crédito') ON CONFLICT (id_movimiento) DO NOTHING;"
            )
            saldo_actual = nuevo

lineas += secuencias([
    ("factura_proveedor", "id_factura"),
    ("detalle_factura", "id_detalle"),
    ("remision_matching", "id_remision"),
    ("validacion_matching", "id_validacion"),
    ("nota_credito", "id_nota"),
    ("movimiento_ajuste_saldo", "id_movimiento"),
    ("historial_vencimiento_factura", "id_historial"),
])
guardar("facturacion", lineas)
