import SiguientePaso from '../../componentes/ui/SiguientePaso';
import { useCompras } from '../../estado/useCompras';
import RegistrarFactura from './paginas/RegistrarFactura';
import './facturacion.css';

export function PaginaRegistrar() {
  const { facturas } = useCompras();
  return (
    <>
      <RegistrarFactura />
      {facturas.some((factura) => factura.estado === 'Borrador' || factura.estado === 'Registrada') && (
        <SiguientePaso
          texto="Hay facturas guardadas pendientes de revisión."
          a="/facturacion/validacion"
          etiqueta="Consultar facturas"
        />
      )}
    </>
  );
}
