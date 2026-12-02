import { useId, useState, type FormEvent } from 'react';
import { notificarMensaje } from '../../../estado/almacenCompras';
import { formatearFechaHora } from '../../../utilidades/fechas';
import { moneda } from '../../../utilidades/formato';
import { aprobarFactura, COMENTARIO_MAXIMO } from '../servicios/aprobacionFactura';
import { historialDe } from '../servicios/historialMatching';
import type { AprobacionFactura as Aprobacion, Factura } from '../tipos';
import './AprobacionFactura.css';

interface ConfirmacionProps {
  factura: Factura;
  usuario: string;
  rol: string;
  onCerrar: () => void;
}

/** SCRUM-681 · Confirmación de la aprobación de una versión conciliada. */
export function ConfirmacionAprobacion({ factura, usuario, rol, onCerrar }: ConfirmacionProps) {
  const id = useId();
  const [comentario, setComentario] = useState('');
  const historial = historialDe(factura);
  const ultima = historial[historial.length - 1];

  const [enviando, setEnviando] = useState(false);

  const confirmar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (enviando) return;
    setEnviando(true);
    try {
      await aprobarFactura(factura.idFactura, { comentario, usuario, rol });
      onCerrar();
    } catch (fallo) {
      notificarMensaje(fallo instanceof Error ? fallo.message : 'No se pudo aprobar la factura.', 'error');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form className="aprobacion-factura" onSubmit={(evento) => void confirmar(evento)} aria-labelledby={`${id}-titulo`}>
      <h3 id={`${id}-titulo`}>Confirmar aprobación</h3>
      <dl className="aprobacion-factura__datos">
        <div>
          <dt>Factura</dt>
          <dd>{factura.numeroFactura}</dd>
        </div>
        <div>
          <dt>Versión</dt>
          <dd>{factura.version ?? 1}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{moneda(factura.total)}</dd>
        </div>
        <div>
          <dt>Matching conforme</dt>
          <dd>
            Intento #{ultima?.intento}
            {ultima && ` · ${formatearFechaHora(ultima.resultado.fecha)}`}
          </dd>
        </div>
      </dl>
      <p className="texto-secundario">
        Se autorizará esta versión para su procesamiento financiero. La aprobación queda registrada y no se puede
        editar.
      </p>
      <label className="campo">
        Comentario (opcional)
        <textarea
          rows={2}
          value={comentario}
          maxLength={COMENTARIO_MAXIMO}
          onChange={(evento) => setComentario(evento.target.value)}
        />
      </label>
      <div className="acciones">
        <button type="submit" disabled={enviando}>{enviando ? 'Aprobando…' : 'Confirmar aprobación'}</button>
        <button type="button" className="btn-secundario" onClick={onCerrar}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Constancia de solo lectura de una aprobación, visible para Facturación. */
export function ConstanciaAprobacion({ aprobacion, vigente }: { aprobacion: Aprobacion; vigente: boolean }) {
  return (
    <section
      className={`aprobacion-factura__constancia ${vigente ? '' : 'aprobacion-factura__constancia--anterior'}`}
      aria-label="Constancia de aprobación"
    >
      <strong>{vigente ? 'Versión aprobada' : `Aprobación de la versión ${aprobacion.version} (ya no vigente)`}</strong>
      <dl className="aprobacion-factura__datos">
        <div>
          <dt>Referencia</dt>
          <dd>{aprobacion.referencia}</dd>
        </div>
        <div>
          <dt>Versión</dt>
          <dd>{aprobacion.version}</dd>
        </div>
        <div>
          <dt>Total aprobado</dt>
          <dd>{moneda(aprobacion.total)}</dd>
        </div>
        <div>
          <dt>Matching</dt>
          <dd>
            Intento #{aprobacion.intentoMatching}
            {aprobacion.referenciaRemision && ` · ${aprobacion.referenciaRemision}`}
          </dd>
        </div>
      </dl>
      {aprobacion.comentario && <p>{aprobacion.comentario}</p>}
      <small className="texto-secundario">
        {aprobacion.usuario} ({aprobacion.rol}) · {formatearFechaHora(aprobacion.fecha)} · Solo lectura
      </small>
    </section>
  );
}
