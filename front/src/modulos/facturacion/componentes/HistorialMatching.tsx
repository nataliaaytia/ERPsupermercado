import { formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import type { EvaluacionMatching } from '../tipos';
import './HistorialMatching.css';

interface Props {
  historial: readonly EvaluacionMatching[];
  versionActual: number;
}

/** SCRUM-678 · Historial de resultados de matching por versión analizada. */
export default function HistorialMatching({ historial, versionActual }: Props) {
  if (historial.length === 0) return null;

  // El más reciente primero.
  const ordenado = [...historial].reverse();

  return (
    <section className="historial-matching" aria-labelledby="historial-matching-titulo">
      <header className="historial-matching__cabecera">
        <h3 id="historial-matching-titulo">Historial de matching</h3>
        <span className="texto-secundario">
          {historial.length === 1 ? '1 evaluación' : `${historial.length} evaluaciones`} · versión actual {versionActual}
        </span>
      </header>

      <div className="tabla-contenedor">
        <table>
          <thead>
            <tr>
              <th>Intento</th>
              <th>Fecha</th>
              <th>Versión analizada</th>
              <th>Motivo</th>
              <th>Total según orden</th>
              <th>Total facturado</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            {ordenado.map((evaluacion, indice) => {
              const conDiferencias = evaluacion.resultado.lineas.filter((linea) => !linea.conforme).length;
              return (
                <tr key={evaluacion.intento} className={indice === 0 ? 'historial-matching__vigente' : undefined}>
                  <td>
                    #{evaluacion.intento}
                    {indice === 0 && <span className="texto-secundario"> (vigente)</span>}
                  </td>
                  <td>{formatearFechaHora(evaluacion.resultado.fecha)}</td>
                  <td>
                    Versión {evaluacion.version}
                    {evaluacion.referenciaRemision && (
                      <span className="historial-matching__referencia">{evaluacion.referenciaRemision}</span>
                    )}
                  </td>
                  <td>{evaluacion.motivo}</td>
                  <td>{moneda(evaluacion.resultado.totalOrden)}</td>
                  <td>{moneda(evaluacion.resultado.totalFacturado)}</td>
                  <td>
                    <span
                      className={evaluacion.resultado.conforme ? 'etiqueta etiqueta--exito' : 'etiqueta etiqueta--error'}
                    >
                      {evaluacion.resultado.conforme ? 'Conforme' : 'Con diferencias'}
                    </span>
                    {conDiferencias > 0 && (
                      <span className="historial-matching__referencia">
                        {conDiferencias === 1 ? '1 línea con diferencias' : `${conDiferencias} líneas con diferencias`}
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
