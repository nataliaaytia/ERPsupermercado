/**
 * Configuración de conexión con el backend (microservicios Spring Boot).
 * Los valores se leen de variables de entorno (ver front/.env.example).
 *
 * Por defecto se usan rutas relativas (/srv/...): en Docker las reenvía nginx
 * (front/nginx.conf) y en desarrollo el proxy de Vite (vite.config.ts), así el
 * navegador siempre habla con el mismo origen y no hay problemas de CORS.
 */
export const configuracionApi = {
  /** ms-proveedores-catalogo */
  proveedores: import.meta.env.VITE_API_PROVEEDORES ?? '/srv/proveedores',
  /** ms-cotizaciones-requisiciones */
  cotizaciones: import.meta.env.VITE_API_COTIZACIONES ?? '/srv/cotizaciones',
  /** ms-ordenes-compra */
  ordenes: import.meta.env.VITE_API_ORDENES ?? '/srv/ordenes',
  /** ms-recepcion-control */
  recepcion: import.meta.env.VITE_API_RECEPCION ?? '/srv/recepcion',
  /** ms-facturacion-matching */
  facturacion: import.meta.env.VITE_API_FACTURACION ?? '/srv/facturacion',
};

/**
 * Microservicios disponibles para las operaciones integradas. El registro de
 * facturas de compra sigue siendo local; el endpoint de envío a Facturación sí
 * consulta el microservicio de matching.
 */
export const conexion = {
  proveedores: true,
  autenticacion: true,
  cotizaciones: true,
  ordenes: true,
  recepcion: true,
  facturacion: true,
} as const;
