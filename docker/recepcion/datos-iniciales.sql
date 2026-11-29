-- Generado por docker/generar-datos-iniciales.py. No editar a mano.
-- Se ejecuta al iniciar el microservicio (después de que Hibernate crea las tablas).
-- Es idempotente: si los registros ya existen, no se duplican.

INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (1, 1, CURRENT_DATE - 2, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-LDV-0412') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (1, 1, 4, 100, 100, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (1, 1, CURRENT_DATE - 2, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (2, 1, CURRENT_DATE - 1, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-LDV-0418') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (2, 2, 5, 60, 55, 'Cadena de frío interrumpida en 5 unidades') ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (2, 2, CURRENT_DATE - 1, 'CONFORME_PARCIAL', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (3, 1, CURRENT_DATE + 0, 'Almacén central', 'PENDIENTE_INSPECCION', 'Entrega parcial', 'REM-LDV-0425') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (3, 3, 4, 100, 0, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (4, 2, CURRENT_DATE - 4, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-DA-1001') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (4, 4, 3, 150, 140, 'Bolsas rotas') ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (3, 4, CURRENT_DATE - 4, 'CONFORME_PARCIAL', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (5, 4, 9, 100, 100, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (4, 5, CURRENT_DATE - 4, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (5, 2, CURRENT_DATE + 0, 'Almacén central', 'PENDIENTE_INSPECCION', 'Entrega parcial', 'REM-DA-1002') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (6, 5, 3, 100, 0, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (6, 3, CURRENT_DATE - 3, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-HT-2001') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (7, 6, 6, 100, 100, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (5, 7, CURRENT_DATE - 3, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (8, 6, 7, 80, 75, 'Empaque húmedo') ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (6, 8, CURRENT_DATE - 3, 'CONFORME_PARCIAL', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (7, 3, CURRENT_DATE - 1, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-HT-2002') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (9, 7, 7, 70, 70, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (7, 9, CURRENT_DATE - 1, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;

-- Las secuencias continúan después de los IDs insertados.
SELECT setval(pg_get_serial_sequence('recepcion', 'id_recepcion'), (SELECT COALESCE(MAX(id_recepcion), 1) FROM recepcion));
SELECT setval(pg_get_serial_sequence('detalle_recepcion', 'id_detalle'), (SELECT COALESCE(MAX(id_detalle), 1) FROM detalle_recepcion));
SELECT setval(pg_get_serial_sequence('inspeccion_calidad', 'id_inspeccion'), (SELECT COALESCE(MAX(id_inspeccion), 1) FROM inspeccion_calidad));
