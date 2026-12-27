'use client';

// Empaque modular: al marcar "Listo para enviar" se eligen los materiales y cuántos de cada uno.
// Una plantilla (ej. "Estándar") llena las cantidades de un toque y se pueden ajustar.
// El costo usa primero las unidades de la compra más vieja de cada material.
import { useEffect, useState } from 'react';
import { api, costoMaterial, type EmpaqueElegido, type InventarioMateriales } from '@/lib/api';

export type EmpaqueValor = { lista: EmpaqueElegido; plantillaNombre: string; total: number; alcanza: boolean; cargado: boolean };

export default function EmpaqueSelector({ onChange }: { onChange: (v: EmpaqueValor) => void }) {
  const [inv, setInv] = useState<InventarioMateriales | null>(null);
  const [error, setError] = useState('');
  const [cant, setCant] = useState<Record<string, number>>({});
  const [plantilla, setPlantilla] = useState<string>('');
  const [quitados, setQuitados] = useState<string[]>([]);

  useEffect(() => {
    api.getMatInventario()
      .then(i => {
        setInv(i);
        const primera = i.plantillas[0];
        if (primera) aplicar(primera.id, i);
      })
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar los materiales'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function aplicar(id: string, i: InventarioMateriales | null = inv) {
    if (!i) return;
    setPlantilla(id);
    if (id === '__none__') { setCant({}); setQuitados([]); return; }
    const t = i.plantillas.find(x => x.id === id);
    if (!t) return;
    const nuevo: Record<string, number> = {};
    const sinStock: string[] = [];
    Object.entries(t.materiales).forEach(([mid, n]) => {
      const m = i.materiales.find(x => x.id === mid);
      if (!m || !m.activo) return;
      const usar = Math.min(n, m.stock);
      if (usar < n) sinStock.push(`${m.nombre}${m.stock > 0 ? ` (solo hay ${m.stock})` : ''}`);
      if (usar > 0) nuevo[mid] = usar;
    });
    setCant(nuevo);
    setQuitados(sinStock);
  }

  function cambiar(id: string, n: number) {
    setCant(prev => {
      const next = { ...prev };
      if (n <= 0) delete next[id]; else next[id] = n;
      return next;
    });
  }

  // Avisar al padre cada vez que cambia algo
  const materiales = (inv?.materiales || []).filter(m => m.activo);
  let total = 0, alcanza = true;
  materiales.forEach(m => {
    const n = cant[m.id] || 0;
    if (!n) return;
    const c = costoMaterial(m, n);
    total += c.costo;
    if (!c.alcanza) alcanza = false;
  });
  total = Math.round(total * 100) / 100;
  const nombrePlantilla = inv?.plantillas.find(p => p.id === plantilla)?.nombre || '';
  const firma = JSON.stringify([cant, plantilla, total, alcanza, !!inv]);
  useEffect(() => {
    onChange({
      lista: Object.entries(cant).filter(([, n]) => n > 0).map(([id, n]) => ({ id, cant: n })),
      plantillaNombre: nombrePlantilla, total, alcanza, cargado: !!inv,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firma]);

  if (error) return <div style={{ fontSize: 13, color: 'var(--rose)' }}>{error}</div>;
  if (!inv) return <div style={{ fontSize: 13, color: 'var(--text-faint)', padding: '8px 0' }}>Cargando materiales…</div>;

  const chip = (id: string, texto: string) => (
    <button key={id} type="button" onClick={() => aplicar(id)}
      style={{
        minHeight: 36, padding: '0 14px', borderRadius: 100, fontSize: 13, cursor: 'pointer', fontFamily: 'inherit',
        border: `1px solid ${plantilla === id ? 'var(--text)' : 'var(--border)'}`,
        background: plantilla === id ? 'var(--text)' : 'var(--surface)', color: plantilla === id ? 'var(--surface)' : 'var(--text)',
      }}>
      {texto}
    </button>
  );

  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        {inv.plantillas.map(p => chip(p.id, p.nombre))}
        {chip('__none__', 'Sin empaque')}
      </div>

      {quitados.length > 0 && (
        <div style={{ fontSize: 12, background: 'var(--amber-bg)', color: '#7A4E17', borderRadius: 4, padding: '8px 10px', marginBottom: 10, lineHeight: 1.45 }}>
          Sin stock suficiente, se ajustó: {quitados.join(', ')}.
        </div>
      )}

      <div style={{ border: '1px solid var(--border)', borderRadius: 4 }}>
        {materiales.length === 0 && (
          <div style={{ padding: 12, fontSize: 13, color: 'var(--text-faint)' }}>No hay materiales. Agrégalos en Materiales.</div>
        )}
        {materiales.map((m, i) => {
          const n = cant[m.id] || 0;
          const c = costoMaterial(m, n);
          const sinStock = m.stock <= 0;
          return (
            <div key={m.id} style={{
              display: 'grid', gridTemplateColumns: '1fr auto 64px', gap: 10, alignItems: 'center', padding: '8px 12px',
              borderTop: i ? '1px solid var(--border)' : 'none', opacity: sinStock && !n ? 0.5 : 1,
            }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13 }}>{m.nombre}</div>
                <div style={{ fontSize: 11, color: !c.alcanza ? 'var(--rose)' : 'var(--text-faint)' }}>
                  {sinStock ? 'sin stock' : `quedan ${m.stock} · $${m.costoSiguiente.toFixed(2)} c/u`}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="btn" aria-label={`Menos ${m.nombre}`} onClick={() => cambiar(m.id, n - 1)} disabled={n <= 0}
                  style={{ minWidth: 32, minHeight: 32, padding: 0, justifyContent: 'center' }}>−</button>
                <span className="tabular" style={{ minWidth: 18, textAlign: 'center', fontWeight: n ? 600 : 400 }}>{n}</span>
                <button type="button" className="btn" aria-label={`Más ${m.nombre}`} onClick={() => cambiar(m.id, n + 1)} disabled={n >= m.stock}
                  style={{ minWidth: 32, minHeight: 32, padding: 0, justifyContent: 'center' }}>+</button>
              </div>
              <span className="tabular" style={{ textAlign: 'right', fontSize: 13, color: n ? 'var(--text)' : 'var(--text-faint)' }}>
                {n ? `$${c.costo.toFixed(2)}` : '—'}
              </span>
            </div>
          );
        })}
        <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 12px', borderTop: '1px solid var(--border)', background: 'var(--bg)', fontWeight: 600, fontSize: 14 }}>
          <span>Total empaque</span>
          <span className="tabular">${total.toFixed(2)}</span>
        </div>
      </div>
      <a href="/materiales" target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', fontSize: 12, color: 'var(--text-soft)', marginTop: 8 }}>
        Registrar una compra de materiales ↗
      </a>
    </div>
  );
}
