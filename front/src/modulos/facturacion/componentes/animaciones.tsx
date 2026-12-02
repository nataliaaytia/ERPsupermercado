/**
 * Animaciones de los dashboards de Facturación: números que suben contando,
 * dona que se llena y barras que crecen. Si el sistema pide reducir el
 * movimiento, se muestran los valores finales sin animar.
 */
import type { ReactNode } from 'react';
import { useNumeroAnimado } from './useNumeroAnimado';
import './animaciones.css';

const formatoPorcentaje = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 1 });
const formatoEntero = new Intl.NumberFormat('es-BO', { maximumFractionDigits: 0 });

/** Número que cuenta hasta su valor (porcentaje o entero). */
export function NumeroAnimado({ valor, porcentaje = false }: { valor: number; porcentaje?: boolean }) {
  const actual = useNumeroAnimado(valor);
  return <>{porcentaje ? `${formatoPorcentaje.format(actual)}%` : formatoEntero.format(Math.round(actual))}</>;
}

/** Dona que se llena hasta `valor` (0–100). */
export function DonaAnimada({
  valor,
  etiqueta,
  descripcion,
}: {
  valor: number;
  etiqueta: string;
  descripcion: string;
}) {
  const actual = useNumeroAnimado(valor, 1100);
  return (
    <div
      className="animacion-dona"
      style={{ background: `conic-gradient(var(--accent) 0 ${actual}%, var(--border-color) ${actual}% 100%)` }}
      role="img"
      aria-label={descripcion}
    >
      <span>
        <strong>{formatoPorcentaje.format(actual)}%</strong>
        <small>{etiqueta}</small>
      </span>
    </div>
  );
}

/** Barra horizontal que crece hasta `porcentaje` (0–100). */
export function BarraAnimada({ porcentaje, retraso = 0 }: { porcentaje: number; retraso?: number }) {
  return (
    <span className="animacion-barra" aria-hidden="true">
      <span style={{ width: `${Math.max(0, Math.min(100, porcentaje))}%`, animationDelay: `${retraso}ms` }} />
    </span>
  );
}

/** Contenedor que aparece deslizándose; `orden` escalona la entrada. */
export function Aparecer({ children, orden = 0, className = '' }: { children: ReactNode; orden?: number; className?: string }) {
  return (
    <div className={`animacion-aparecer ${className}`} style={{ animationDelay: `${orden * 90}ms` }}>
      {children}
    </div>
  );
}
