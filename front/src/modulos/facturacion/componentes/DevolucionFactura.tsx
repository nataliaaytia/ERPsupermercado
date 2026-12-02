import { useId, useState, type FormEvent } from 'react';
import { notificarMensaje } from '../../../estado/almacenCompras';
import { formatearFechaHora } from '../../../utilidades/fechas';
import {
  devolverFactura,
  diferenciasObservadas,
  MOTIVO_MAXIMO,
  MOTIVO_MINIMO,
} from '../servicios/devolucionFactura';
import type { DevolucionFactura as Devolucion, Factura } from '../tipos';
import './DevolucionFactura.css';

interface FormularioProps {
  factura: Factura;
  usuario: string;
  rol: string;
  onCerrar: () => void;
}

/** SCRUM-680 · Formulario de devolución con motivo. */
export function FormularioDevolucion({ factura, usuario, rol, onCerrar }: FormularioProps) {
  const id = useId();
  const diferencias = diferenciasObservadas(factura);
  const [seleccionadas, setSeleccionadas] = useState<string[]>(diferencias);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');

  const alternar = (diferencia: string) =>
    setSeleccionadas((actuales) =>
      actuales.includes(diferencia) ? actuales.filter((item) => item !== diferencia) : [...actuales, diferencia],
    );

  const [enviando, setEnviando] = useState(false);

  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (enviando) return;
    setEnviando(true);
    try {
      await devolverFactura(factura.idFactura, { motivo, diferencias: seleccionadas, usuario, rol });
      onCerrar();
    } catch (fallo) {
      const mensaje = fallo instanceof Error ? fallo.message : 'No se pudo devolver la factura.';
      setError(mensaje);
      notificarMensaje(mensaje, 'error');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="devolucion-factura" onSubmit={(evento) => void enviar(evento)} aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`}>Devolver factura {factura.numeroFactura} para corrección</h3>
      <p className="texto-secundario">
        Versión {factura.version ?? 1}. Al devolverla, esta versión queda observada y no podrá aprobarse; el
        proveedor deberá enviar una versión corregida.
      </p>

      <fieldset className="devolucion-factura__diferencias">
        <legend>Diferencias que requieren atención</legend>
        {diferencias.length === 0 ? (
          <p className="texto-secundario">El resultado no tiene diferencias por línea.</p>
        ) : (
          diferencias.map((diferencia) => (
            <label key={diferencia} className="devolucion-factura__opcion">
              <input
                type="checkbox"
                checked={seleccionadas.includes(diferencia)}
                onChange={() => alternar(diferencia)}
              />
              <span>{diferencia}</span>
            </label>
          ))
        )}
      </fieldset>

      <label className="campo">
        Motivo de la devolución
        <textarea
          rows={3}
          value={motivo}
          maxLength={MOTIVO_MAXIMO}
          placeholder="Ej. Se facturan 10 bolsas de azúcar rechazadas en inspección. Emitir factura por las 140 aceptadas."
          onChange={(evento) => {
            setMotivo(evento.target.value);
            setError('');
          }}
          aria-describedby={`${id}-ayuda`}
          required
        />
        <small id={`${id}-ayuda`} className="texto-secundario">
          {motivo.trim().length}/{MOTIVO_MAXIMO} · mínimo {MOTIVO_MINIMO} caracteres
        </small>
      </label>

      {error && (
        <p className="alerta alerta--error" role="alert">
          {error}
        </p>
      )}

      <div className="acciones">
        <button type="submit" disabled={enviando || motivo.trim().length < MOTIVO_MINIMO || seleccionadas.length === 0}>
          {enviando ? 'Devolviendo…' : 'Confirmar devolución'}
        </button>
        <button type="button" className="btn-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Observación de una devolución: motivo, diferencias, quién y cuándo. */
export function ObservacionDevolucion({ devolucion, titulo }: { devolucion: Devolucion; titulo?: string }) {
  return (
    <section className="devolucion-factura__observacion" aria-label="Observación de la devolución">
      <strong>{titulo ?? `Versión ${devolucion.version} devuelta para corrección`}</strong>
      <p>{devolucion.motivo}</p>
      {devolucion.diferencias.length > 0 && (
        <ul>
          {devolucion.diferencias.map((diferencia) => (
            <li key={diferencia}>{diferencia}</li>
          ))}
        </ul>
      )}
      <small className="texto-secundario">
        {devolucion.usuario} ({devolucion.rol}) · {formatearFechaHora(devolucion.fecha)}
        {devolucion.intentoMatching ? ` · según el intento de matching #${devolucion.intentoMatching}` : ''}
      </small>
    </section>
  );
}

/** Historial de devoluciones de la factura (la más reciente primero). */
export function HistorialDevoluciones({ devoluciones }: { devoluciones: readonly Devolucion[] }) {
  if (devoluciones.length === 0) return null;
  return (
    <section className="devolucion-factura__historial" aria-labelledby="historial-devoluciones-titulo">
      <h3 id="historial-devoluciones-titulo">Devoluciones</h3>
      {[...devoluciones].reverse().map((devolucion) => (
        <ObservacionDevolucion key={`${devolucion.version}-${devolucion.fecha}`} devolucion={devolucion} />
      ))}
    </section>
  );
}
