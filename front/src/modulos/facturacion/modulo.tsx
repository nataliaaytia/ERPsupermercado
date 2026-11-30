import { Receipt } from 'lucide-react';
import type { ModuloConfig } from '../../app/tiposModulo';
import ValidacionFacturas from './paginas/ValidacionFacturas';
import DashboardAbastecimiento from './paginas/DashboardAbastecimiento';
import DashboardRecepcionCalidad from './paginas/DashboardRecepcionCalidad';
import EnvioFacturacion from './paginas/EnvioFacturacion';
import NotasCredito from './paginas/NotasCredito';
import AplicarNotasCredito from './paginas/AplicarNotasCredito';
import RespuestasFacturacion from './paginas/RespuestasFacturacion';
import ProgramarVencimientos from './paginas/ProgramarVencimientos';
import HistorialAjustesObligaciones from './paginas/HistorialAjustesObligaciones';
import DashboardFacturacion from './paginas/DashboardFacturacion';
import SeguimientoVencimientos from './paginas/SeguimientoVencimientos';
import { PaginaRegistrar } from './vistas';

export const moduloFacturacion: ModuloConfig = {
  id: 'facturacion',
  ruta: '/facturacion',
  titulo: 'Facturación',
  descripcion: 'Registro de facturas de proveedores y validación de tres vías antes de remitirlas a pagos.',
  icono: Receipt,
  imagen: '/multimedia/imagenes/proveedores1.avif',
  secciones: [
    {
      ruta: 'registrar',
      etiqueta: 'Registrar factura',
      descripcion: 'Registra los datos fiscales y las líneas de la factura comercial de una orden confirmada.',
      elemento: <PaginaRegistrar />,
    },
    {
      ruta: 'validacion',
      etiqueta: 'Validación y pagos',
      descripcion: 'Consulta facturas guardadas, compara factura, orden de compra y recepción (3-way matching) y envía a pagos las conformes.',
      elemento: <ValidacionFacturas />,
    },
    {
      ruta: 'notas-credito',
      etiqueta: 'Notas de crédito',
      descripcion: 'Registra notas de crédito de proveedores vinculadas a facturas de compra y devoluciones.',
      elemento: <NotasCredito />,
    },
    {
      ruta: 'aplicar-notas-credito',
      etiqueta: 'Aplicar notas de crédito',
      descripcion: 'Aplica notas validadas a obligaciones de compra y consulta el saldo y movimiento confirmados por backend.',
      elemento: <AplicarNotasCredito />,
    },
    {
      ruta: 'historial-ajustes-obligaciones',
      etiqueta: 'Historial de ajustes',
      descripcion: 'Consulta las notas de crédito y movimientos vinculados a una obligación.',
      elemento: <HistorialAjustesObligaciones />,
    },
    {
      ruta: 'programar-vencimientos',
      etiqueta: 'Programar vencimientos',
      descripcion: 'Programa o reprograma vencimientos de obligaciones y consulta su historial.',
      elemento: <ProgramarVencimientos />,
    },
    {
      ruta: 'seguimiento-vencimientos',
      etiqueta: 'Seguimiento de vencimientos',
      descripcion: 'Consulta obligaciones vencidas, próximas y en plazo según fecha de corte y anticipación.',
      elemento: <SeguimientoVencimientos />,
    },
    {
      ruta: 'envio-facturacion',
      etiqueta: 'Envío a Facturación',
      descripcion: 'Envía versiones de facturas aprobadas y consulta el estado de publicación.',
      elemento: <EnvioFacturacion />,
    },
    {
      ruta: 'respuestas-facturacion',
      etiqueta: 'Respuestas de Facturación',
      descripcion: 'Consulta las respuestas de aceptación o rechazo vinculadas con cada solicitud de envío.',
      elemento: <RespuestasFacturacion />,
    },
    {
      ruta: 'dashboard-control-facturacion',
      etiqueta: 'Control de facturación (KPI-06)',
      descripcion: 'Mide la proporción de facturas conciliadas correctamente y consulta el detalle de matching vigente.',
      elemento: <DashboardFacturacion />,
    },
    {
      ruta: 'dashboard',
      etiqueta: 'Dashboard de compras',
      descripcion: 'Consulta las entregas completas, la competencia de cotizaciones y los compromisos vencidos.',
      elemento: <DashboardAbastecimiento />,
    },
    {
      ruta: 'recepcion-calidad',
      etiqueta: 'Dashboard de recepción',
      descripcion: 'Sigue la conformidad de las recepciones y los productos aceptados (KPI-04 y KPI-05).',
      elemento: <DashboardRecepcionCalidad />,
    },
  ],
};
