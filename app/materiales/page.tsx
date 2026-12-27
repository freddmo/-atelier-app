// app/materiales/page.tsx
// Materiales de empaque: inventario por compras (cada compra con su precio por unidad),
// registrar compras, editar materiales y plantillas de empaque.
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/auth';
import { api, type InventarioMateriales, type MaterialInv, type PlantillaEmpaque } from '@/lib/api';
import Navbar from '@/components/Navbar';

const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fecha = (f: string) => f ? new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const label: React.CSSProperties = { fontSize: 12, color: 'var(--text-soft)', display: 'block', marginBottom: 6 };

export default function MaterialesPage() {
  const router = useRouter();
  const [usuario, setUsuario] = useState('');
  const [esAdmin, setEsAdmin] = useState(false);
  const [inv, setInv] = useState<InventarioMateriales | null>(null);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState<string>('');
  const [toast, setToast] = useState('');

  const cargar = useCallback(() => {
    api.getMatInventario().then(i => { setInv(i); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudo cargar'));
  }, []);

  useEffect(() => {
    const u = auth.getUser();
    if (!u) { router.replace('/login'); return; }
    if (u.rol === 'stock') { router.replace('/stock'); return; }
    setUsuario(u.usuario);
    setEsAdmin(u.rol === 'admin');
    cargar();
  }, [router, cargar]);

  function aviso(t: string) { setToast(t); setTimeout(() => setToast(''), 3000); }

  return (
    <>
      <Navbar />
      <div className="fade-in" style={{ maxWidth: 820, margin: '0 auto', padding: '24px 20px 64px' }}>
        <h1 className="display" style={{ fontSize: 40, fontWeight: 300, margin: '0 0 4px', lineHeight: 1 }}>Materiales</h1>
        <p style={{ fontSize: 13, color: 'var(--text-soft)', margin: '0 0 18px' }}>
          Cada compra guarda su precio por unidad. Al empacar se usan primero las unidades de la compra más vieja.
          {inv && <> Valor de lo que tienes hoy: <strong>{money(inv.valorTotal)}</strong>.</>}
        </p>

        {error && <div style={{ background: 'var(--rose-bg)', color: 'var(--rose)', padding: 12, borderRadius: 6, marginBottom: 14 }}>{error}</div>}
        {!inv && !error && <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>Cargando…</div>}

        {inv && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <CompraForm inv={inv} usuario={usuario} onGuardado={(t) => { aviso(t); cargar(); }} />

            <div className="card m-pad" style={{ padding: 22 }}>
              <h2 className="display" style={{ fontSize: 22, fontWeight: 400, margin: '0 0 10px' }}>Inventario</h2>
              {inv.materiales.map(m => (
                <MaterialFila key={m.id} m={m} abierto={abierto === m.id} onToggle={() => setAbierto(abierto === m.id ? '' : m.id)}
                  usuario={usuario} esAdmin={esAdmin} onCambio={(t) => { aviso(t); cargar(); }} />
              ))}
              <NuevoMaterial usuario={usuario} onGuardado={(t) => { aviso(t); cargar(); }} />
            </div>

            <div className="card m-pad" style={{ padding: 22 }}>
              <h2 className="display" style={{ fontSize: 22, fontWeight: 400, margin: '0 0 4px' }}>Plantillas de empaque</h2>
              <p style={{ fontSize: 12, color: 'var(--text-soft)', margin: '0 0 12px' }}>
                Al marcar un pedido como “Listo para enviar”, la plantilla llena las cantidades y las puedes ajustar.
              </p>
              {inv.plantillas.map(t => (
                <PlantillaEditor key={t.id} plantilla={t} inv={inv} usuario={usuario} onGuardado={(x) => { aviso(x); cargar(); }} />
              ))}
              <PlantillaEditor inv={inv} usuario={usuario} onGuardado={(x) => { aviso(x); cargar(); }} />
            </div>
          </div>
        )}
      </div>
      {toast && (
        <div style={{ position: 'fixed', bottom: 24, left: '50%', transform: 'translateX(-50%)', background: 'var(--text)', color: 'var(--surface)', padding: '12px 22px', borderRadius: 4, fontSize: 13, zIndex: 100, boxShadow: '0 10px 30px rgba(0,0,0,0.15)' }}>
          {toast}
        </div>
      )}
    </>
  );
}

// ───────────────── Registrar compra ─────────────────

function CompraForm({ inv, usuario, onGuardado }: { inv: InventarioMateriales; usuario: string; onGuardado: (t: string) => void }) {
  const [mat, setMat] = useState('');
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [cantidad, setCantidad] = useState('');
  const [modo, setModo] = useState<'unidad' | 'total'>('unidad');
  const [precio, setPrecio] = useState('');
  const [f, setF] = useState(hoy());
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cant = Number(cantidad) || 0, pr = Number(precio) || 0;
  const unidad = modo === 'unidad' ? pr : (cant ? pr / cant : 0);
  const total = modo === 'unidad' ? pr * cant : pr;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!mat) { alert('Elige el material'); return; }
    if (mat === '__nuevo__' && !nombreNuevo.trim()) { alert('Escribe el nombre del material nuevo'); return; }
    if (!(cant > 0) || !(pr > 0)) { alert('Completa cantidad y precio'); return; }
    setGuardando(true);
    try {
      await api.comprarMaterial({
        materialId: mat === '__nuevo__' ? undefined : mat, nombreNuevo: mat === '__nuevo__' ? nombreNuevo.trim() : undefined,
        cantidad: cant, ...(modo === 'unidad' ? { costoUnitario: pr } : { precioTotal: pr }), fecha: f, nota: nota.trim(),
      }, usuario);
      onGuardado(`Compra registrada: ${cant} u. a ${money(unidad)} c/u`);
      setCantidad(''); setPrecio(''); setNota(''); setNombreNuevo('');
    } catch (err) {
      alert('No se pudo guardar: ' + (err instanceof Error ? err.message : 'error'));
    } finally {
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} className="card m-pad" style={{ padding: 22 }}>
      <h2 className="display" style={{ fontSize: 22, fontWeight: 400, margin: '0 0 12px' }}>Registrar compra</h2>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
        <div>
          <label style={label} htmlFor="mat">Material</label>
          <select id="mat" className="input" value={mat} onChange={e => setMat(e.target.value)}>
            <option value="">— Elegir —</option>
            {inv.materiales.filter(m => m.activo).map(m => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            <option value="__nuevo__">+ Material nuevo…</option>
          </select>
          {mat === '__nuevo__' && (
            <input className="input" style={{ marginTop: 6 }} placeholder="Ej: Medias de compresión" value={nombreNuevo} onChange={e => setNombreNuevo(e.target.value)} />
          )}
        </div>
        <div>
          <label style={label} htmlFor="cant">Cantidad</label>
          <input id="cant" className="input tabular" type="number" min={1} step={1} inputMode="numeric" value={cantidad} onChange={e => setCantidad(e.target.value)} placeholder="0" />
        </div>
        <div>
          <label style={label} htmlFor="precio">
            <button type="button" onClick={() => setModo('unidad')} style={{ all: 'unset', cursor: 'pointer', fontWeight: modo === 'unidad' ? 600 : 400, textDecoration: modo === 'unidad' ? 'underline' : 'none' }}>Precio por unidad</button>
            {' · '}
            <button type="button" onClick={() => setModo('total')} style={{ all: 'unset', cursor: 'pointer', fontWeight: modo === 'total' ? 600 : 400, textDecoration: modo === 'total' ? 'underline' : 'none' }}>Total</button>
          </label>
          <input id="precio" className="input tabular" type="number" min={0} step="0.01" inputMode="decimal" value={precio} onChange={e => setPrecio(e.target.value)} placeholder="0.00" />
        </div>
        <div>
          <label style={label} htmlFor="fecha">Fecha</label>
          <input id="fecha" className="input" type="date" value={f} onChange={e => setF(e.target.value)} />
        </div>
      </div>
      <input className="input" style={{ marginTop: 12 }} placeholder="Nota (opcional): dónde se compró" value={nota} onChange={e => setNota(e.target.value)} />
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, marginTop: 14, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, color: 'var(--text-soft)' }}>
          {cant > 0 && pr > 0 ? <>{cant} u. × {money(unidad)} = <strong>{money(total)}</strong> · lo paga ScrubMe</> : 'La compra cuenta como gasto de ScrubMe.'}
        </span>
        <button className="btn btn-primary" type="submit" disabled={guardando} style={{ minHeight: 44 }}>{guardando ? 'Guardando…' : 'Guardar compra'}</button>
      </div>
    </form>
  );
}

// ───────────────── Material (fila del inventario) ─────────────────

function MaterialFila({ m, abierto, onToggle, usuario, esAdmin, onCambio }: {
  m: MaterialInv; abierto: boolean; onToggle: () => void; usuario: string; esAdmin: boolean; onCambio: (t: string) => void;
}) {
  const [nombre, setNombre] = useState(m.nombre);
  const [min, setMin] = useState(String(m.stockMinimo));
  const bajo = m.stockMinimo > 0 && m.stock <= m.stockMinimo;

  async function guardar(activo = m.activo) {
    try {
      await api.guardarMaterial({ materialId: m.id, nombre: nombre.trim() || m.nombre, stockMinimo: Number(min) || 0, activo }, usuario);
      onCambio(activo ? 'Material guardado' : 'Material ocultado');
    } catch (e) { alert('No se pudo guardar: ' + (e instanceof Error ? e.message : 'error')); }
  }
  async function borrar(compraId: string) {
    if (!confirm('¿Borrar esta compra? Solo se puede si no se usó ninguna unidad.')) return;
    try { await api.borrarCompraMaterial(compraId, usuario); onCambio('Compra borrada'); }
    catch (e) { alert('No se pudo borrar: ' + (e instanceof Error ? e.message : 'error')); }
  }

  return (
    <div style={{ borderTop: '1px solid var(--border)', opacity: m.activo ? 1 : 0.55 }}>
      <button type="button" onClick={onToggle} style={{ all: 'unset', cursor: 'pointer', display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, width: '100%', padding: '12px 0', boxSizing: 'border-box' }}>
        <div>
          <div style={{ fontSize: 15 }}>{m.nombre}{!m.activo && ' (oculto)'}</div>
          <div style={{ fontSize: 12, color: 'var(--text-soft)' }}>
            {m.stock > 0 ? `siguiente unidad a ${money(m.costoSiguiente)}` : 'sin stock'} · valor {money(m.valor)}
          </div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div className="display tabular" style={{ fontSize: 22, color: m.stock <= 0 ? 'var(--rose)' : bajo ? '#8A5A1E' : 'var(--text)' }}>{m.stock}</div>
          {bajo && m.stock > 0 && <div style={{ fontSize: 11, color: '#8A5A1E' }}>reponer</div>}
        </div>
      </button>
      {abierto && (
        <div style={{ padding: '0 0 14px' }}>
          <div style={{ fontSize: 12, color: 'var(--text-soft)', marginBottom: 6 }}>Compras (la más nueva arriba)</div>
          {m.compras.length === 0 && <div style={{ fontSize: 13, color: 'var(--text-faint)' }}>Todavía no hay compras.</div>}
          {m.compras.map(c => (
            <div key={c.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 10, alignItems: 'center', fontSize: 13, padding: '6px 0', borderBottom: '1px dashed var(--border)' }}>
              <span>{fecha(c.fecha)} · {c.cantidad} u. a {money(c.costo)}{c.inicial ? ' · inventario inicial' : ''}{c.nota && !c.inicial ? ` · ${c.nota}` : ''}</span>
              <span className="tabular" style={{ color: 'var(--text-soft)' }}>quedan {c.restante}</span>
              {esAdmin && c.restante === c.cantidad && !c.inicial
                ? <button className="btn" onClick={() => borrar(c.id)} style={{ minHeight: 32, fontSize: 12 }}>Borrar</button>
                : <span />}
            </div>
          ))}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px auto', gap: 8, marginTop: 12, alignItems: 'end' }}>
            <div><label style={label}>Nombre</label><input className="input" value={nombre} onChange={e => setNombre(e.target.value)} /></div>
            <div><label style={label}>Avisar con</label><input className="input tabular" type="number" min={0} value={min} onChange={e => setMin(e.target.value)} /></div>
            <button className="btn" onClick={() => guardar()} style={{ minHeight: 40 }}>Guardar</button>
          </div>
          <button className="btn" onClick={() => guardar(!m.activo)} style={{ marginTop: 8, minHeight: 36, fontSize: 12 }}>
            {m.activo ? 'Ocultar este material' : 'Volver a mostrar'}
          </button>
        </div>
      )}
    </div>
  );
}

function NuevoMaterial({ usuario, onGuardado }: { usuario: string; onGuardado: (t: string) => void }) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState('');
  const [min, setMin] = useState('5');
  async function guardar() {
    if (!nombre.trim()) return;
    try { await api.guardarMaterial({ nombre: nombre.trim(), stockMinimo: Number(min) || 0 }, usuario); setNombre(''); setAbierto(false); onGuardado('Material creado'); }
    catch (e) { alert('No se pudo crear: ' + (e instanceof Error ? e.message : 'error')); }
  }
  if (!abierto) return <button className="btn" onClick={() => setAbierto(true)} style={{ marginTop: 12, minHeight: 40 }}>+ Material nuevo</button>;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px auto', gap: 8, marginTop: 12, alignItems: 'end' }}>
      <div><label style={label}>Nombre</label><input className="input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: Tarjeta de agradecimiento" autoFocus /></div>
      <div><label style={label}>Avisar con</label><input className="input tabular" type="number" min={0} value={min} onChange={e => setMin(e.target.value)} /></div>
      <button className="btn btn-primary" onClick={guardar} style={{ minHeight: 40 }}>Crear</button>
    </div>
  );
}

// ───────────────── Plantillas ─────────────────

function PlantillaEditor({ plantilla, inv, usuario, onGuardado }: {
  plantilla?: PlantillaEmpaque; inv: InventarioMateriales; usuario: string; onGuardado: (t: string) => void;
}) {
  const nueva = !plantilla;
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(plantilla?.nombre || '');
  const [cant, setCant] = useState<Record<string, number>>(plantilla?.materiales || {});
  const mats = inv.materiales.filter(m => m.activo);
  const resumen = mats.filter(m => (cant[m.id] || 0) > 0).map(m => `${m.nombre} ×${cant[m.id]}`).join(' · ') || 'vacía';
  const costo = mats.reduce((s, m) => s + (cant[m.id] || 0) * m.costoSiguiente, 0);

  async function guardar(activa = true) {
    if (activa && !nombre.trim()) { alert('Ponle un nombre'); return; }
    if (!activa && !confirm(`¿Borrar la plantilla "${plantilla?.nombre}"?`)) return;
    try {
      await api.guardarPlantillaEmpaque({ plantillaId: plantilla?.id, nombre: nombre.trim(), materiales: cant, activa }, usuario);
      onGuardado(activa ? 'Plantilla guardada' : 'Plantilla borrada');
      setAbierto(false);
      if (nueva) { setNombre(''); setCant({}); }
    } catch (e) { alert('No se pudo guardar: ' + (e instanceof Error ? e.message : 'error')); }
  }

  if (!abierto) {
    return nueva
      ? <button className="btn" onClick={() => setAbierto(true)} style={{ marginTop: 12, minHeight: 40 }}>+ Plantilla nueva</button>
      : (
        <button type="button" onClick={() => setAbierto(true)} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%', padding: '10px 0', borderTop: '1px solid var(--border)', boxSizing: 'border-box' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
            <span style={{ fontSize: 15 }}>{plantilla!.nombre}</span>
            <span className="tabular" style={{ fontSize: 13, color: 'var(--text-soft)' }}>≈ {money(costo)}</span>
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-soft)' }}>{resumen}</div>
        </button>
      );
  }

  return (
    <div style={{ borderTop: '1px solid var(--border)', padding: '12px 0' }}>
      <label style={label}>Nombre de la plantilla</label>
      <input className="input" value={nombre} onChange={e => setNombre(e.target.value)} placeholder="Ej: Funda, Dos cajas" />
      <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {mats.map(m => {
          const n = cant[m.id] || 0;
          return (
            <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 14 }}>
              <span>{m.nombre}</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button type="button" className="btn" onClick={() => setCant({ ...cant, [m.id]: Math.max(0, n - 1) })} style={{ minWidth: 32, minHeight: 32, padding: 0, justifyContent: 'center' }}>−</button>
                <span className="tabular" style={{ minWidth: 18, textAlign: 'center' }}>{n}</span>
                <button type="button" className="btn" onClick={() => setCant({ ...cant, [m.id]: n + 1 })} style={{ minWidth: 32, minHeight: 32, padding: 0, justifyContent: 'center' }}>+</button>
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={() => guardar(true)} style={{ minHeight: 40 }}>Guardar</button>
        <button className="btn" onClick={() => setAbierto(false)} style={{ minHeight: 40 }}>Cancelar</button>
        {!nueva && <button className="btn" onClick={() => guardar(false)} style={{ minHeight: 40, color: 'var(--rose)' }}>Borrar plantilla</button>}
      </div>
    </div>
  );
}
