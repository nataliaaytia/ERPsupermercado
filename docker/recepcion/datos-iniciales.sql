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
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (8, 4, CURRENT_DATE - 5, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-ES-3001') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (10, 8, 10, 200, 200, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (8, 10, CURRENT_DATE - 5, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (11, 8, 2, 150, 150, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (9, 11, CURRENT_DATE - 5, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (9, 5, CURRENT_DATE - 4, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-DA-1003') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (12, 9, 1, 300, 290, '10 bolsas con humedad') ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (10, 12, CURRENT_DATE - 4, 'CONFORME_PARCIAL', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (13, 9, 8, 200, 200, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (11, 13, CURRENT_DATE - 4, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (10, 5, CURRENT_DATE - 1, 'Almacén central', 'PENDIENTE_INSPECCION', 'Entrega parcial', 'REM-DA-1004') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (14, 10, 8, 200, 0, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO recepcion (id_recepcion, id_orden, fecha, almacen, estado, observacion, documento) VALUES (11, 6, CURRENT_DATE - 3, 'Almacén central', 'AUTORIZADA', 'Entrega parcial', 'REM-LDV-0430') ON CONFLICT (id_recepcion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (15, 11, 4, 200, 200, NULL) ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (12, 15, CURRENT_DATE - 3, 'CONFORME', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO detalle_recepcion (id_detalle, id_recepcion, producto_id, cantidad_recibida, cantidad_aceptada, observacion) VALUES (16, 11, 5, 100, 96, '4 botellas vencidas') ON CONFLICT (id_detalle) DO NOTHING;
INSERT INTO inspeccion_calidad (id_inspeccion, id_detalle, fecha, resultado, observacion) VALUES (13, 16, CURRENT_DATE - 3, 'CONFORME_PARCIAL', 'Inspección registrada') ON CONFLICT (id_inspeccion) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (1, 1, 1, 4, CURRENT_DATE - 2, 100) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (2, 2, 1, 5, CURRENT_DATE - 1, 55) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (3, 4, 2, 3, CURRENT_DATE - 4, 140) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (4, 4, 2, 9, CURRENT_DATE - 4, 100) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (5, 6, 3, 6, CURRENT_DATE - 3, 100) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (6, 6, 3, 7, CURRENT_DATE - 3, 75) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (7, 7, 3, 7, CURRENT_DATE - 1, 70) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (8, 8, 4, 10, CURRENT_DATE - 5, 200) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (9, 8, 4, 2, CURRENT_DATE - 5, 150) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (10, 9, 5, 1, CURRENT_DATE - 4, 290) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (11, 9, 5, 8, CURRENT_DATE - 4, 200) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (12, 11, 6, 4, CURRENT_DATE - 3, 200) ON CONFLICT (id_movimiento) DO NOTHING;
INSERT INTO movimiento_recepcion_abastecimiento (id_movimiento, id_recepcion, id_orden, producto_id, fecha, cantidad_neta) VALUES (13, 11, 6, 5, CURRENT_DATE - 3, 96) ON CONFLICT (id_movimiento) DO NOTHING;

-- Las secuencias continúan después de los IDs insertados.
SELECT setval(pg_get_serial_sequence('movimiento_recepcion_abastecimiento', 'id_movimiento'), (SELECT COALESCE(MAX(id_movimiento), 1) FROM movimiento_recepcion_abastecimiento));
SELECT setval(pg_get_serial_sequence('recepcion', 'id_recepcion'), (SELECT COALESCE(MAX(id_recepcion), 1) FROM recepcion));
SELECT setval(pg_get_serial_sequence('detalle_recepcion', 'id_detalle'), (SELECT COALESCE(MAX(id_detalle), 1) FROM detalle_recepcion));
SELECT setval(pg_get_serial_sequence('inspeccion_calidad', 'id_inspeccion'), (SELECT COALESCE(MAX(id_inspeccion), 1) FROM inspeccion_calidad));
