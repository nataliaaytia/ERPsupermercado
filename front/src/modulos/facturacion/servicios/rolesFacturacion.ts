/**
 * Traduce el rol de la sesión (como se guarda en Proveedores) al código de rol
 * que entiende el servidor de Facturación en la cabecera X-Rol-Usuario.
 */
const ROLES: Record<string, string> = {
  'responsable de facturación': 'ENCARGADO_FACTURACION',
  'responsable de facturación/pagos': 'ENCARGADO_FACTURACION',
  'encargado de facturación': 'ENCARGADO_FACTURACION',
  'administrador de compras': 'ADMIN',
  administrador: 'ADMIN',
  auditor: 'AUDITOR',
  gerente: 'RESPONSABLE_FINANCIERO',
  'responsable financiero': 'RESPONSABLE_FINANCIERO',
  tesorería: 'TESORERIA',
  'jefe de compras': 'COMPRAS',
  comprador: 'COMPRAS',
  'encargado de recepción': 'ALMACEN',
};

export function rolParaFacturacion(rol: string): string {
  const clave = rol.trim().toLocaleLowerCase('es-BO');
  return ROLES[clave] ?? rol.trim().toUpperCase().replace(/\s+/g, '_');
}
