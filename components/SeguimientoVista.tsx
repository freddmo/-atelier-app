'use client';

// Lo que ve la clienta: la imagen "Estado de tu pedido" con la etapa encerrada,
// igual que cuando se la mandamos a mano, más el detalle de sus prendas.
import { Seguimiento } from '@/lib/types';

// Dónde está cada etapa dentro de la imagen (1024 × 768)
const ZONAS: Record<number, { cx: number; cy: number; rx: number; ry: number }> = {
  1: { cx: 208, cy: 334, rx: 136, ry: 102 },
  2: { cx: 488, cy: 326, rx: 132, ry: 114 },
  3: { cx: 780, cy: 320, rx: 142, ry: 108 },
  4: { cx: 858, cy: 600, rx: 164, ry: 154 },
  5: { cx: 545, cy: 582, rx: 120, ry: 130 },
  6: { cx: 282, cy: 562, rx: 136, ry: 118 },
};

const COLORES_ETAPA: Record<number, string> = {
  1: '#5DBB4C', 2: '#1FB5C9', 3: '#1E4E9C', 4: '#E8B923', 5: '#E07A7A', 6: '#222222',
};

function fmtFecha(d: string) {
  if (!d || isNaN(Date.parse(d + 'T12:00:00'))) return '';
  return new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'long' });
}

export function ImagenEtapa({ etapa }: { etapa: number }) {
  const z = ZONAS[etapa];
  return (
    <div style={{ position: 'relative', width: '100%', borderRadius: 10, overflow: 'hidden', boxShadow: '0 6px 24px rgba(0,0,0,0.12)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/estado-pedido.jpg" alt="Estado de tu pedido" style={{ width: '100%', display: 'block' }} />
      {z && (
        <svg viewBox="0 0 1024 768" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}>
          <g transform={`rotate(-4 ${z.cx} ${z.cy})`} fill="none" stroke="#E3262E" strokeLinecap="round">
            <ellipse className="seg-trazo" cx={z.cx} cy={z.cy} rx={z.rx} ry={z.ry} strokeWidth={7} />
            <ellipse className="seg-trazo seg-trazo2" cx={z.cx + 4} cy={z.cy - 3} rx={z.rx + 6} ry={z.ry - 4} strokeWidth={3} opacity={0.7} />
          </g>
        </svg>
      )}
      <style>{`
        .seg-trazo { stroke-dasharray: 1200; stroke-dashoffset: 1200; animation: seg-dibujar 1.1s ease-out forwards; }
        .seg-trazo2 { animation-delay: .35s; }
        @keyframes seg-dibujar { to { stroke-dashoffset: 0; } }
      `}</style>
    </div>
  );
}

export default function SeguimientoVista({ s }: { s: Seguimiento }) {
  const actual = s.etapas.find(e => e.n === s.etapa);
  const color = COLORES_ETAPA[s.etapa] || '#222';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div style={{ textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: '#7a7168', letterSpacing: '0.08em', textTransform: 'uppercase' }}>ScrubMe · Seguimiento</div>
        <h1 style={{ margin: '6px 0 0', fontSize: 26, fontWeight: 600, color: '#1A1814' }}>
          {s.nombre ? `¡Hola ${s.nombre}!` : '¡Hola!'}
        </h1>
      </div>

      {s.cancelado ? (
        <div style={{ background: '#fff', borderRadius: 10, padding: 22, textAlign: 'center', border: '1px solid #eadfd2' }}>
          <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 6 }}>Este pedido fue cancelado</div>
          <div style={{ fontSize: 14, color: '#7a7168' }}>Si tienes dudas, escríbenos por WhatsApp o Instagram.</div>
        </div>
      ) : (
        <>
          <ImagenEtapa etapa={s.etapa} />

          <div style={{ background: '#fff', borderRadius: 10, padding: 22, border: '1px solid #eadfd2', borderTop: `5px solid ${color}` }}>
            <div style={{ fontSize: 12, color: '#7a7168', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
              Etapa {s.etapa} de 6
            </div>
            <div style={{ fontSize: 22, fontWeight: 600, margin: '4px 0 6px', color: '#1A1814' }}>{actual?.titulo}</div>
            <div style={{ fontSize: 15, color: '#4a443d', lineHeight: 1.5 }}>{actual?.texto}</div>

            {/* Barra de avance */}
            <div style={{ display: 'flex', gap: 5, marginTop: 18 }}>
              {s.etapas.map(e => (
                <div key={e.n} title={e.titulo} style={{
                  flex: 1, height: 7, borderRadius: 4,
                  background: e.n <= s.etapa ? color : '#ece6de',
                }} />
              ))}
            </div>
            {s.actualizado && (
              <div style={{ fontSize: 12, color: '#9a9187', marginTop: 10 }}>Última actualización: {fmtFecha(s.actualizado)}</div>
            )}
          </div>

          {s.prendas.length > 0 && (
            <div style={{ background: '#fff', borderRadius: 10, padding: 22, border: '1px solid #eadfd2' }}>
              <div style={{ fontSize: 12, color: '#7a7168', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                Tus prendas
              </div>
              {s.prendas.map((p, i) => {
                return (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '10px 0', borderTop: i ? '1px solid #f1ebe3' : 'none', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 15, color: '#1A1814' }}>{p.cantidad > 1 ? `${p.cantidad} × ` : ''}{p.nombre}</div>
                      <div style={{ fontSize: 13, color: '#9a9187' }}>
                        {[p.talla, p.largo, p.color].filter(Boolean).join(' · ')}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      <div style={{ textAlign: 'center', fontSize: 13, color: '#9a9187' }}>
        ¿Dudas? Escríbenos por WhatsApp o Instagram con tu código <b className="mono">{s.codigo}</b>
      </div>
    </div>
  );
}
