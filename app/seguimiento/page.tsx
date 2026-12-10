'use client';

// Página pública para escribir el código de seguimiento (ej. SM-7K3X9P).
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function BuscarSeguimientoPage() {
  const router = useRouter();
  const [codigo, setCodigo] = useState('');

  function buscar(e: React.FormEvent) {
    e.preventDefault();
    let c = codigo.toUpperCase().replace(/\s+/g, '').trim();
    if (!c) return;
    if (!c.startsWith('SM-')) c = 'SM-' + c.replace(/^SM/, '');
    router.push('/seguimiento/' + encodeURIComponent(c));
  }

  return (
    <main style={{ minHeight: '100vh', background: '#F3EEE6', padding: '60px 16px' }}>
      <form onSubmit={buscar} style={{ maxWidth: 420, margin: '0 auto', background: '#fff', borderRadius: 10, padding: 28, border: '1px solid #eadfd2', textAlign: 'center' }}>
        <div style={{ fontSize: 13, color: '#7a7168', letterSpacing: '0.08em', textTransform: 'uppercase' }}>ScrubMe</div>
        <h1 style={{ margin: '6px 0 6px', fontSize: 24, fontWeight: 600 }}>¿Dónde está mi pedido?</h1>
        <p style={{ fontSize: 14, color: '#7a7168', margin: '0 0 20px' }}>Escribe el código de seguimiento que te enviamos.</p>
        <input
          value={codigo}
          onChange={e => setCodigo(e.target.value)}
          placeholder="SM-7K3X9P"
          autoCapitalize="characters"
          className="input"
          style={{ width: '100%', fontSize: 20, textAlign: 'center', letterSpacing: '0.1em', padding: '12px 14px', marginBottom: 14 }}
        />
        <button className="btn btn-primary" type="submit" style={{ width: '100%', padding: '12px 0', fontSize: 15 }}>Ver mi pedido</button>
      </form>
    </main>
  );
}
