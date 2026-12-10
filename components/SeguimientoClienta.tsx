'use client';

// Caja dentro del pedido: código de seguimiento de la clienta, con botones para
// copiar el link o mandárselo por WhatsApp con el mensaje ya escrito.
import { useState } from 'react';
import { api } from '@/lib/api';
import { auth } from '@/lib/auth';
import { Pedido } from '@/lib/types';

// Etapa que ve la clienta según el estado del pedido en la app
const ETAPA_DE_ESTADO: Record<string, string> = {
  'HACER PEDIDO': 'Tu orden ya fue receptada',
  'PEDIDO HECHO': 'Tu pedido ya fue realizado',
  'EN TRANSITO A FL': 'Tu pedido ya fue realizado',
  'CON FREDDY': 'Ha llegado a nuestra bodega en USA',
  'EN CAMINO A EC': 'Ya fue enviado a Ecuador',
  'EN BODEGA EC': '¡Ya está aquí! Llegó a Ecuador',
  'LISTO PARA ENVIAR': '¡Ya está aquí! Llegó a Ecuador',
  'ENTREGADO': '¡En camino a ti!',
};

// Dominio público de ScrubMe: el link siempre sale con este, aunque la app se abra desde vercel.app
const DOMINIO_PUBLICO = 'https://scrubmecu.com';

function telWhatsApp(t: string) {
  let d = String(t || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('593')) return d;
  if (d.length === 10 && d.startsWith('0')) return '593' + d.slice(1);
  if (d.length === 9 && d.startsWith('9')) return '593' + d;
  return d; // otro país: se usa tal cual
}

export default function SeguimientoClienta({ pedido }: { pedido: Pedido }) {
  const [codigo, setCodigo] = useState(String(pedido.CODIGO_SEGUIMIENTO || '').trim());
  const [cargando, setCargando] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [error, setError] = useState('');

  const link = codigo ? `${DOMINIO_PUBLICO}/seguimiento/${codigo}` : '';
  const nombre = String(pedido.CLIENTE_NOMBRE || '').trim().split(/\s+/)[0] || '';
  const etapa = ETAPA_DE_ESTADO[String(pedido.ESTATUS_ENVIO || '').toUpperCase()] || '';
  const tel = telWhatsApp(pedido.cliente?.TELEFONO || '');
  const mensaje =
    `Hola ${nombre} 👋 ` +
    (etapa ? `Tu pedido de ScrubMe está en la etapa: *${etapa}*.\n\n` : '\n\n') +
    `Puedes ver en qué va tu pedido cuando quieras aquí:\n${link}\n\nTu código de seguimiento es *${codigo}* 💙`;

  async function crear() {
    const user = auth.getUser();
    if (!user) return;
    setCargando(true); setError('');
    try {
      setCodigo(await api.getCodigoSeguimiento(pedido.ORDEN_ID, user.usuario));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el código');
    } finally {
      setCargando(false);
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch { /* algunos navegadores no dejan copiar */ }
  }

  return (
    <div style={{ marginTop: 22, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
      <div style={{ fontSize: 11, color: 'var(--text-faint)', letterSpacing: '0.08em', marginBottom: 8 }}>
        SEGUIMIENTO PARA LA CLIENTA
      </div>
      {!codigo ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13, color: 'var(--text-soft)' }}>Este pedido todavía no tiene código.</span>
          <button className="btn" onClick={crear} disabled={cargando}>{cargando ? 'Creando…' : 'Crear código'}</button>
          {error && <span style={{ fontSize: 12, color: 'var(--red, #b33)' }}>{error}</span>}
        </div>
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="mono" style={{ fontSize: 18, letterSpacing: '0.08em', padding: '4px 10px', background: 'var(--bg)', borderRadius: 4 }}>
            {codigo}
          </span>
          <button className="btn" onClick={copiar}>{copiado ? '✓ Copiado' : '🔗 Copiar link'}</button>
          <a
            className="btn btn-success"
            href={`https://wa.me/${tel}?text=${encodeURIComponent(mensaje)}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: 'none' }}
          >
            📲 Enviar por WhatsApp
          </a>
          <a href={`/seguimiento/${codigo}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13, color: 'var(--text-soft)' }}>
            Ver como la clienta ↗
          </a>
          {!tel && (
            <span style={{ fontSize: 12, color: 'var(--text-faint)', width: '100%' }}>
              La clienta no tiene teléfono guardado: WhatsApp se abrirá para que elijas el chat.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
