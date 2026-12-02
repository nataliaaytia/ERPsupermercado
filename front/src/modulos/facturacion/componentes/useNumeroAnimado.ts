/** Valor numérico que avanza suavemente (lo usan las animaciones de los dashboards). */
import { useEffect, useRef, useState } from 'react';

function reducirMovimiento(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Valor que avanza suavemente desde el anterior hasta `destino`. */
export function useNumeroAnimado(destino: number, duracion = 900): number {
  const [valor, setValor] = useState(0);
  const desde = useRef(0);

  useEffect(() => {
    if (reducirMovimiento()) {
      desde.current = destino;
      const marco = requestAnimationFrame(() => setValor(destino));
      return () => cancelAnimationFrame(marco);
    }
    const inicio = performance.now();
    const origen = desde.current;
    let marco = 0;
    const paso = (ahora: number) => {
      const avance = Math.min(1, (ahora - inicio) / duracion);
      const suavizado = 1 - Math.pow(1 - avance, 3);
      const actual = origen + (destino - origen) * suavizado;
      desde.current = actual;
      setValor(actual);
      if (avance < 1) marco = requestAnimationFrame(paso);
    };
    marco = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(marco);
  }, [destino, duracion]);

  return valor;
}

