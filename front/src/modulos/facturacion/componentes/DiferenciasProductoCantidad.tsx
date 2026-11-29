import type { ResultadoDiferenciasProducto, TipoDiferencia } from '../servicios/diferenciasProductoCantidad';
import './DiferenciasProductoCantidad.css';

const CLASE_TIPO: Record<TipoDiferencia, string> = {
  'Producto ajeno': 'etiqueta etiqueta--error',
  'Cantidad no aceptada': 'etiqueta etiqueta--advertencia',
  Excedente: 'etiqueta etiqueta--error',
};

function plural(cantidad: number, singular: string, varios: string): string {
  return `${cantidad} ${cantidad === 1 ? singular : varios}`;
}

interface Props {
  resultado: ResultadoDiferenciasProducto;
}

/** SCRUM-675 · Productos ajenos, cantidades no aceptadas y excedentes por línea. */
export default function DiferenciasProductoCantidad({ resultado }: Props) {
  if (resultado.lineas.length === 0) return null;

  return (
    <section className="diferencias-producto" aria-labelledby="diferencias-producto-titulo">
      <header className="diferencias-producto__cabecera">
        <h3 id="diferencias-producto-titulo">Diferencias de productos y cantidades</h3>
        <span className="texto-secundario">Frente a {resultado.numeroOrden} y sus recepciones validadas</span>
      </header>

      <div className="tabla-contenedor">
        <table>
          <thead>
            <tr>
              <th>Línea</th>
              <th>Producto</th>
              <th>Facturado</th>
              <th>Ordenado</th>
              <th>Recibido</th>
              <th>Aceptado</th>
              <th>Disponible</th>
              <th>Diferencias</th>
            </tr>
          </thead>
          <tbody>
            {resultado.lineas.map((linea) => (
              <tr key={`${linea.numeroLinea}-${linea.idDetalleOrden}`}>
                <td>{linea.numeroLinea}</td>
                <td>{linea.descripcion}</td>
                <td>{linea.cantidadFacturada}</td>
                <td>{linea.cantidadOrdenada ?? '—'}</td>
                <td>{linea.cantidadRecibida}</td>
                <td>{linea.cantidadAceptada}</td>
                <td>
                  <strong>{linea.disponible}</strong>
                  {linea.facturadoEnOtras > 0 && (
                    <span className="texto-secundario"> ({linea.facturadoEnOtras} ya facturadas)</span>
                  )}
                </td>
                <td>
                  {linea.diferencias.length === 0 ? (
                    <span className="etiqueta etiqueta--exito">Sin diferencias</span>
                  ) : (
                    <ul className="diferencias-producto__lista">
                      {linea.diferencias.map((diferencia) => (
                        <li key={diferencia.tipo}>
                          <span className={CLASE_TIPO[diferencia.tipo]}>{diferencia.tipo}</span>{' '}
                          <strong>{plural(diferencia.unidades, 'unidad', 'unidades')}</strong>
                          <ul className="diferencias-producto__referencias">
                            {diferencia.referencias.map((referencia) => (
                              <li key={referencia}>{referencia}</li>
                            ))}
                          </ul>
                        </li>
                      ))}
                    </ul>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {resultado.conforme ? (
        <p className="alerta alerta--exito">
          Todas las líneas corresponden a productos de la orden y a mercadería aceptada.
        </p>
      ) : (
        <p className="alerta alerta--advertencia" role="alert">
          La factura incluye{' '}
          {[
            resultado.productosAjenos > 0 && plural(resultado.productosAjenos, 'producto ajeno', 'productos ajenos'),
            resultado.unidadesNoAceptadas > 0 &&
              `${plural(resultado.unidadesNoAceptadas, 'unidad no aceptada', 'unidades no aceptadas')}`,
            resultado.unidadesExcedentes > 0 && plural(resultado.unidadesExcedentes, 'unidad excedente', 'unidades excedentes'),
          ]
            .filter(Boolean)
            .join(', ')}
          . Revisa las referencias de cada línea antes de continuar.
        </p>
      )}
    </section>
  );
}
