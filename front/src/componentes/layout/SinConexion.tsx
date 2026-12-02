import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { RefreshCw, ServerCrash, TriangleAlert } from 'lucide-react';
import {
  cuandoReconecte,
  iniciarMonitorConexion,
  useIdsServidoresCaidos,
  useServidoresCaidos,
  verificarServidores,
  type IdServidor,
} from '../../servicios/api/monitorConexion';
import { cargarServicio } from '../../servicios/sincronizacion';
import './SinConexion.css';

const SERVIDORES: IdServidor[] = ['proveedores', 'cotizaciones', 'ordenes', 'recepcion', 'facturacion'];

/** Servidor del que depende cada módulo, según el inicio de su ruta. */
const SERVIDOR_POR_RUTA: ReadonlyArray<[string, IdServidor]> = [
  ['/proveedores', 'proveedores'],
  ['/requisiciones', 'cotizaciones'],
  ['/ordenes-compra', 'ordenes'],
  ['/recepcion', 'recepcion'],
  ['/facturacion', 'facturacion'],
];

function servidorDeRuta(ruta: string): IdServidor | undefined {
  return SERVIDOR_POR_RUTA.find(([inicio]) => ruta === inicio || ruta.startsWith(`${inicio}/`))?.[1];
}

/**
 * Aviso de servidores caídos. Si se cae el servidor del módulo abierto, ese
 * módulo muestra "¡Ups! Algo salió mal" (la cabecera sigue disponible para ir
 * a otro módulo). En los demás módulos solo aparece un aviso pequeño, porque
 * siguen funcionando con normalidad.
 */
export default function SinConexion() {
  const caidos = useServidoresCaidos();
  const idsCaidos = useIdsServidoresCaidos();
  const { pathname } = useLocation();
  const [reintentando, setReintentando] = useState(false);

  useEffect(() => {
    const detener = iniciarMonitorConexion();
    // Al volver un servidor se recargan sus datos.
    const quitar = SERVIDORES.map((servidor) => cuandoReconecte(servidor, () => void cargarServicio(servidor)));
    return () => {
      detener();
      quitar.forEach((accion) => accion());
    };
  }, []);

  if (caidos.length === 0) return null;

  const reintentar = async () => {
    setReintentando(true);
    await verificarServidores();
    setReintentando(false);
  };

  const servidorActual = servidorDeRuta(pathname);
  const indiceActual = servidorActual ? idsCaidos.indexOf(servidorActual) : -1;

  const boton = (
    <button type="button" className="sin-conexion__boton" onClick={reintentar} disabled={reintentando}>
      <RefreshCw size={16} aria-hidden="true" className={reintentando ? 'sin-conexion__girando' : ''} />
      {reintentando ? 'Comprobando…' : 'Reintentar ahora'}
    </button>
  );

  // El módulo abierto sigue funcionando: aviso pequeño que no bloquea nada.
  if (indiceActual === -1) {
    return (
      <div className="sin-conexion-aviso" role="status">
        <TriangleAlert size={18} aria-hidden="true" className="sin-conexion-aviso__icono" />
        <p>
          <strong>
            {caidos.length === 1 ? `${caidos[0]} no responde.` : `No responden: ${caidos.join(', ')}.`}
          </strong>{' '}
          Este módulo sigue funcionando con normalidad.
        </p>
        {boton}
      </div>
    );
  }

  const nombreActual = caidos[indiceActual];
  const otrosCaidos = caidos.filter((_, indice) => indice !== indiceActual);

  return (
    <div className="sin-conexion" role="alertdialog" aria-modal="false" aria-labelledby="sin-conexion-titulo">
      <div className="sin-conexion__tarjeta">
        <div className="sin-conexion__icono" aria-hidden="true">
          <ServerCrash size={40} />
        </div>
        <h1 id="sin-conexion-titulo">¡Ups! Algo salió mal</h1>
        <p>
          No pudimos conectarnos con el servidor de {nombreActual}. Es posible que el servicio esté detenido o en
          mantenimiento.
        </p>
        {otrosCaidos.length > 0 && <p>Tampoco responden: {otrosCaidos.join(', ')}.</p>}
        <p>Los demás módulos siguen disponibles desde el menú superior.</p>
        <p className="sin-conexion__estado">
          <span className="sin-conexion__punto" aria-hidden="true" />
          Intentando reconectar automáticamente…
        </p>
        {boton}
      </div>
    </div>
  );
}
