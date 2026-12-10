'use client';

// Página pública: la clienta entra con su código y ve dónde está su pedido.
// No pide inicio de sesión.
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Seguimiento } from '@/lib/types';
import SeguimientoVista from '@/components/SeguimientoVista';

export default function SeguimientoPage() {
  const params = useParams();
  const router = useRouter();
  const codigo = decodeURIComponent(String(params.codigo || '')).toUpperCase().trim();
  const [s, setS] = useState<Seguimiento | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let vivo = true;
    setS(null); setError('');
    api.getSeguimiento(codigo)
      .then(r => { if (vivo) setS(r); })
      .catch(e => { if (vivo) setError(e instanceof Error ? e.message : 'No pudimos cargar tu pedido'); });
    return () => { vivo = false; };
  }, [codigo]);

  return (
    <main style={{ minHeight: '100vh', background: '#F3EEE6', padding: '28px 16px 48px' }}>
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        {!s && !error && (
          <div style={{ textAlign: 'center', padding: 60, color: '#7a7168' }}>Buscando tu pedido…</div>
        )}
        {error && (
          <div style={{ background: '#fff', borderRadius: 10, padding: 26, textAlign: 'center', border: '1px solid #eadfd2' }}>
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 8 }}>No encontramos tu pedido</div>
            <div style={{ fontSize: 14, color: '#7a7168', marginBottom: 18 }}>{error}</div>
            <button className="btn" onClick={() => router.push('/seguimiento')}>Buscar con otro código</button>
          </div>
        )}
        {s && <SeguimientoVista s={s} />}
      </div>
    </main>
  );
}
