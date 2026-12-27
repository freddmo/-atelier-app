// app/finanzas/page.tsx
// Finanzas v3: Quincena (reparto 1–15 y 16–fin de mes), ScrubMe (la caja de la empresa) y Gastos.
// Desde ene 2027 el reparto es la ganancia completa de los pedidos con encargo; sueldos, comisiones,
// suscripciones y demás gastos los paga ScrubMe. Las cuentas bancarias se llevan en Excel.

'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { auth } from '@/lib/auth';
import { api, TIPOS_GASTO, type CajaScrubMe, type Corte, type Gasto, type GrupoCaja, type TipoGasto } from '@/lib/api';
import Navbar from '@/components/Navbar';

const V3_INICIO = '2027-01-01';

// ───────────────────────── utilidades ─────────────────────────

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoy = () => ymd(new Date());
const sumarDias = (f: string, n: number) => { const [y, m, d] = f.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };

function money(n: number) {
  const s = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (n < 0 ? '−$' : '$') + s;
}
function fechaCorta(f: string) {
  if (!f) return '';
  return new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}
function fechaLarga(f: string) {
  if (!f) return '';
  return new Date(f + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Cortes:
//   - hasta el 14 oct 2026: del 15 de un mes al 14 del siguiente (sistema anterior)
//   - 15 al 31 oct 2026: corte de transición
//   - desde nov 2026: quincenas, del 1 al 15 y del 16 al último día del mes
type RangoCorte = { desde: string; hasta: string };
const INICIO_QUINCENAS = '2026-11-01';
const INICIO_TRANSICION = '2026-10-15';
function corteDe(fecha: string): RangoCorte {
  const [y, m, d] = fecha.split('-').map(Number);
  if (fecha >= INICIO_QUINCENAS) {
    if (d <= 15) return { desde: ymd(new Date(y, m - 1, 1)), hasta: ymd(new Date(y, m - 1, 15)) };
    return { desde: ymd(new Date(y, m - 1, 16)), hasta: ymd(new Date(y, m, 0)) };
  }
  if (fecha >= INICIO_TRANSICION) return { desde: INICIO_TRANSICION, hasta: '2026-10-31' };
  const ini = d >= 15 ? new Date(y, m - 1, 15) : new Date(y, m - 2, 15);
  const fin = new Date(ini.getFullYear(), ini.getMonth() + 1, 14);
  return { desde: ymd(ini), hasta: ymd(fin) };
}
function sumarDia(f: string, n: number) {
  const [y, m, d] = f.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
}
function moverCorte(c: RangoCorte, n: number): RangoCorte {
  let r = c;
  for (let i = 0; i < Math.abs(n); i++) r = n > 0 ? corteDe(sumarDia(r.hasta, 1)) : corteDe(sumarDia(r.desde, -1));
  return r;
}

const T = {
  label: { fontSize: 12, color: 'var(--text-soft)', display: 'block', marginBottom: 6 } as React.CSSProperties,
  h2: { fontSize: 24, fontWeight: 400, margin: '0 0 12px' } as React.CSSProperties,
  row: { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '7px 0', fontSize: 14 } as React.CSSProperties,
  sub: { fontSize: 12, color: 'var(--text-soft)' } as React.CSSProperties,
};

function Fila({ label, valor, color, fuerte, borde }: { label: React.ReactNode; valor: number; color?: string; fuerte?: boolean; borde?: boolean }) {
  return (
    <div style={{ ...T.row, fontWeight: fuerte ? 600 : 400, borderTop: borde ? '1px solid var(--border)' : undefined, marginTop: borde ? 4 : 0, paddingTop: borde ? 10 : 7 }}>
      <span>{label}</span>
      <span className="tabular" style={{ color }}>{money(valor)}</span>
    </div>
  );
}

function Chips<V extends string>({ opciones, valor, onChange }: { opciones: { v: V; t: string }[]; valor: V; onChange: (v: V) => void }) {
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      {opciones.map(o => (
        <button key={o.v} type="button" onClick={() => onChange(o.v)}
          style={{
            minHeight: 44, padding: '0 14px', borderRadius: 100, fontSize: 14, cursor: 'pointer', fontFamily: 'inherit',
            border: `1px solid ${valor === o.v ? 'var(--text)' : 'var(--border)'}`,
            background: valor === o.v ? 'var(--text)' : 'var(--surface)', color: valor === o.v ? 'var(--surface)' : 'var(--text)',
          }}>
          {o.t}
        </button>
      ))}
    </div>
  );
}

function Aviso({ children, tono = 'amber' }: { children: React.ReactNode; tono?: 'amber' | 'rose' | 'green' }) {
  const c = { amber: ['var(--amber-bg)', '#7A4E17'], rose: ['var(--rose-bg)', 'var(--rose)'], green: ['var(--green-bg)', 'var(--green)'] }[tono];
  return <div style={{ background: c[0], color: c[1], borderRadius: 6, padding: '12px 14px', fontSize: 13, lineHeight: 1.5 }}>{children}</div>;
}

// ───────────────────────── página ─────────────────────────

type Tab = 'corte' | 'scrubme' | 'gastos';

export default function FinanzasPage() {
  const router = useRouter();
  const [listo, setListo] = useState(false);
  const [usuario, setUsuario] = useState('');
  const [tab, setTab] = useState<Tab>('corte');

  useEffect(() => {
    const user = auth.getUser();
    if (!user) { router.replace('/login'); return; }
    if (user.rol !== 'admin') { router.replace('/pedidos'); return; }
    setUsuario(user.usuario);
    setListo(true);
  }, [router]);

  if (!listo) return null;

  const tabs: { id: Tab; t: string }[] = [{ id: 'corte', t: 'Quincena' }, { id: 'scrubme', t: 'ScrubMe' }, { id: 'gastos', t: 'Gastos' }];

  return (
    <>
      <Navbar />
      <div className="fade-in" style={{ maxWidth: 820, margin: '0 auto', padding: '24px 20px 64px' }}>
        <h1 className="display" style={{ fontSize: 40, fontWeight: 300, margin: '0 0 14px', lineHeight: 1 }}>Finanzas</h1>
        <nav style={{ display: 'flex', borderBottom: '1px solid var(--border)', marginBottom: 18 }}>
          {tabs.map(x => (
            <button key={x.id} onClick={() => setTab(x.id)}
              style={{
                flex: 1, minHeight: 44, background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit',
                fontSize: 14, color: tab === x.id ? 'var(--text)' : 'var(--text-soft)', fontWeight: tab === x.id ? 600 : 400,
                borderBottom: `2px solid ${tab === x.id ? 'var(--text)' : 'transparent'}`, marginBottom: -1,
              }}>
              {x.t}
            </button>
          ))}
        </nav>

        {tab === 'corte' && <CorteTab usuario={usuario} inicio="2026-10-15" />}
        {tab === 'scrubme' && <ScrubMeTab usuario={usuario} />}
        {tab === 'gastos' && <GastosTab usuario={usuario} />}
      </div>
    </>
  );
}

// ───────────────────────── CORTE ─────────────────────────

function CorteTab({ usuario, inicio }: { usuario: string; inicio: string }) {
  const [rango, setRango] = useState<RangoCorte | null>(null);
  const [donacion, setDonacion] = useState('');
  const [corte, setCorte] = useState<Corte | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [verPedidos, setVerPedidos] = useState(false);
  const [cerrando, setCerrando] = useState(false);
  const [caja, setCaja] = useState<CajaScrubMe | null>(null);

  // Por defecto: el corte anterior si todavía no se cerró; si no, el actual.
  useEffect(() => {
    const actual = corteDe(hoy());
    const anterior = moverCorte(actual, -1);
    api.getCortesCerrados()
      .then(cs => {
        const cerradoAnterior = cs.some(c => c.desde === anterior.desde);
        setRango(anterior.desde >= inicio && !cerradoAnterior ? anterior : actual);
      })
      .catch(() => setRango(actual));
  }, [inicio]);

  const esAnterior = !!rango && rango.desde < inicio;
  // En el sistema anterior el corte empezaba el 15 y el 15 ya había entrado en el corte previo.
  const desdeConsulta = rango ? (esAnterior ? sumarDias(rango.desde, 1) : rango.desde) : '';

  const cargar = useCallback(() => {
    if (!rango) return;
    setCargando(true); setError('');
    api.getCorte(desdeConsulta, rango.hasta, Number(donacion) || 0)
      .then(setCorte)
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudo calcular el corte'))
      .finally(() => setCargando(false));
  }, [rango, desdeConsulta, donacion]);

  useEffect(() => {
    const t = setTimeout(cargar, 350); // espera a que termines de escribir la donación
    return () => clearTimeout(t);
  }, [cargar]);

  // Desde ene 2027: lo que entró y salió de ScrubMe en esta quincena
  useEffect(() => {
    setCaja(null);
    if (!rango || rango.desde < V3_INICIO) return;
    api.getCajaScrubMe(rango.desde, rango.hasta).then(setCaja).catch(() => setCaja(null));
  }, [rango]);

  async function cerrar() {
    if (!rango || !corte?.totales) return;
    const t = corte.totales;
    if (!confirm(`¿Cerrar el corte ${fechaLarga(rango.desde)} – ${fechaLarga(rango.hasta)}?\n\nA cada uno: ${money(t.porSocio)}${corte.sistema === 'v3' ? '' : `\nDonación: ${money(t.donacion)}`}\n\nDespués de cerrarlo, estos números ya no cambian.`)) return;
    setCerrando(true);
    try {
      await api.cerrarCorte(rango.desde, rango.hasta, Number(donacion) || 0, usuario);
      cargar();
    } catch (e) {
      alert('No se pudo cerrar: ' + (e instanceof Error ? e.message : 'error'));
    } finally {
      setCerrando(false);
    }
  }

  if (!rango) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>Cargando…</div>;

  const t = corte?.totales;
  const abierto = corte?.estado === 'ABIERTO';
  const terminado = rango.hasta < hoy();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Selector de corte */}
      <div className="card" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 6 }}>
        <button className="btn" aria-label="Corte anterior" onClick={() => { setRango(moverCorte(rango, -1)); setDonacion(''); }} style={{ border: 0, minHeight: 44, minWidth: 44, justifyContent: 'center' }}>‹</button>
        <div style={{ textAlign: 'center' }}>
          <div className="tabular" style={{ fontSize: 15, fontWeight: 600 }}>
            {fechaCorta(desdeConsulta || rango.desde)} – {fechaLarga(rango.hasta)}
          </div>
          <span className="pill" style={{
            marginTop: 4,
            background: corte?.estado === 'CERRADO' ? 'var(--green-bg)' : esAnterior ? 'var(--blue-bg)' : 'var(--amber-bg)',
            color: corte?.estado === 'CERRADO' ? 'var(--green)' : esAnterior ? 'var(--blue)' : '#8A5A1E',
          }}>
            {corte?.estado === 'CERRADO' ? 'Cerrado' : esAnterior ? 'Sistema anterior' : terminado ? 'Listo para cerrar' : 'Abierto'}
          </span>
        </div>
        <button className="btn" aria-label="Corte siguiente" onClick={() => { setRango(moverCorte(rango, 1)); setDonacion(''); }} style={{ border: 0, minHeight: 44, minWidth: 44, justifyContent: 'center' }}>›</button>
      </div>

      {error && <Aviso tono="rose">{error}</Aviso>}
      {cargando && !corte && <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>Calculando…</div>}

      {/* ---------- Corte del sistema anterior ---------- */}
      {corte && esAnterior && corte.anterior && (
        <div className="card m-pad" style={{ padding: 22, opacity: cargando ? 0.5 : 1 }}>
          <h2 className="display" style={T.h2}>Reparto (sistema anterior)</h2>
          <p style={{ ...T.sub, margin: '0 0 12px', lineHeight: 1.5 }}>
            Este corte es de antes del {fechaLarga(inicio)}: cuenta los pedidos entregados y pagados completos según su fecha de cobro.
            Empieza el {fechaCorta(desdeConsulta)} porque el día 15 ya entró en el corte previo.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 12 }}>
            <SocioBox nombre="Freddy" monto={corte.anterior.repartible.porFreddyFinal} />
            <SocioBox nombre="Mildred" monto={corte.anterior.repartible.porSocio} />
          </div>
          <Fila label={`Ganancia de ${corte.anterior.repartible.cantidadPedidos} pedidos cobrados`} valor={corte.anterior.repartible.gananciaPedidosPagados} />
          <Fila label="− Gastos fijos" valor={-corte.anterior.repartible.gastosFijos} color="var(--rose)" />
          <DonacionInput valor={donacion} onChange={setDonacion} />
          <Fila label="Neto a repartir" valor={corte.anterior.repartible.neto} fuerte borde />
          {corte.anterior.repartible.cubiertoPorFreddy > 0 && (
            <p style={{ ...T.sub, margin: '6px 0 0' }}>A Freddy se le suma {money(corte.anterior.repartible.cubiertoPorFreddy)} que puso de su bolsillo (regla anterior).</p>
          )}
        </div>
      )}

      {/* ---------- Corte del sistema nuevo ---------- */}
      {corte && !esAnterior && t && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, opacity: cargando ? 0.5 : 1, transition: 'opacity .2s' }}>
          {corte.esPrimerCorte && abierto && (
            <Aviso tono="green">Primer corte del sistema nuevo: incluye también los pedidos hechos antes del {fechaLarga(inicio)} que el sistema anterior no llegó a repartir (marcados “de antes”).</Aviso>
          )}
          {corte.avisos.length > 0 && (
            <Aviso>
              <strong>{corte.avisos.length} pedido{corte.avisos.length === 1 ? '' : 's'} sin factura FIGS.</strong>{' '}
              Cárgalas antes de cerrar para que el reparto use el costo real de la prenda:{' '}
              {corte.avisos.map(a => `${a.ordenId} (${a.cliente})`).join(', ')}.
            </Aviso>
          )}

          <div className="card m-pad" style={{ padding: 22 }}>
            <h2 className="display" style={T.h2}>Reparto</h2>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginBottom: 8 }}>
              <SocioBox nombre="Freddy" monto={t.porSocio} />
              <SocioBox nombre="Mildred" monto={t.porSocio} />
            </div>
            {Object.entries(corte.gastosSocio || {}).map(([socio, monto]) => (
              <p key={socio} style={{ ...T.sub, margin: '0 0 6px', lineHeight: 1.45 }}>
                {socio === 'FREDDY' ? 'Freddy' : 'Mildred'}: pusiste {money(monto)} de tu bolsillo (comida, uber…). Queda registrado a tu nombre; no se descuenta otra vez.
              </p>
            ))}
            <div style={{ marginTop: 8 }} />
            <Fila label={`Ganancia de ${t.cantPedidos} pedido${t.cantPedidos === 1 ? '' : 's'} del corte`} valor={t.gananciaPedidos} />
            {corte.sistema !== 'v3' && <>
              <Fila label="− Sueldo de Sebas" valor={-t.sueldos} color={t.sueldos ? 'var(--rose)' : undefined} />
              {abierto ? <DonacionInput valor={donacion} onChange={setDonacion} />
                : <Fila label="− Donación a ScrubMe" valor={-t.donacion} />}
            </>}
            <Fila label="Neto a repartir" valor={t.neto} fuerte borde color={t.neto < 0 ? 'var(--rose)' : undefined} />
            <div style={{ ...T.row, color: 'var(--text-soft)' }}><span>÷ 2, a cada uno</span><span className="tabular">{money(t.porSocio)}</span></div>
          </div>

          {corte.sistema === 'v3'
            ? <PeriodoScrubMe caja={caja} />
            : (
          <div className="card m-pad" style={{ padding: 22 }}>
            <h2 className="display" style={{ ...T.h2, marginBottom: 2 }}>Negocio</h2>
            <p style={{ ...T.sub, margin: '0 0 10px' }}>Lo que entra y sale del capital de ScrubMe en este corte</p>
            <div style={{ ...T.sub, fontWeight: 600, marginTop: 4 }}>Entró</div>
            <Fila label="Ganancia de stock" valor={t.gananciaStock} />
            <Fila label="Donación" valor={t.donacion} />
            <div style={{ ...T.sub, fontWeight: 600, marginTop: 8 }}>Salió</div>
            {corte.gastosNegocioDetalle.length === 0
              ? <div style={{ ...T.sub, padding: '6px 0' }}>Nada registrado todavía</div>
              : corte.gastosNegocioDetalle.map(g => <Fila key={g.categoria} label={g.categoria} valor={-g.monto} />)}
            <Fila label="Resultado del corte" valor={t.resultadoNegocio} fuerte borde color={t.resultadoNegocio < 0 ? 'var(--rose)' : 'var(--green)'} />
            {t.resultadoNegocio < 0 && <p style={{ fontSize: 12, color: 'var(--rose)', margin: '4px 0 0' }}>El capital del negocio bajó en este corte.</p>}
          </div>
            )}

          <div className="card m-pad" style={{ padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <h2 className="display" style={{ ...T.h2, margin: 0 }}>Pedidos del corte</h2>
              <button className="btn" onClick={() => setVerPedidos(!verPedidos)} style={{ minHeight: 40 }}>{verPedidos ? 'Ocultar' : `Ver ${corte.pedidos.length}`}</button>
            </div>
            {verPedidos && (
              <div style={{ marginTop: 10 }}>
                {corte.pedidos.length === 0 && <div style={{ ...T.sub, padding: '10px 0' }}>No hay pedidos en este corte.</div>}
                {corte.pedidos.map(p => (
                  <div key={p.ordenId} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ ...T.row, padding: 0 }}>
                      <a href={`/pedido/${encodeURIComponent(p.ordenId)}`} style={{ fontWeight: 600, color: 'var(--text)', textDecoration: 'none' }}>{p.ordenId} · {p.cliente}</a>
                      <span className="tabular" style={{ fontWeight: 600, color: p.gananciaReparto < 0 ? 'var(--rose)' : undefined }}>{money(p.gananciaReparto)}</span>
                    </div>
                    <div style={{ ...T.sub, margin: '2px 0 6px' }}>{fechaCorta(p.fecha)} · {p.metodoEnvio || 'sin envío'} · venta {money(p.venta)}</div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      {p.transicion && <span className="pill" style={{ background: 'var(--blue-bg)', color: 'var(--blue)', textTransform: 'none' }}>de antes</span>}
                      <span className="pill" style={{ textTransform: 'none', background: p.prendaReal ? 'var(--green-bg)' : 'var(--rose-bg)', color: p.prendaReal ? 'var(--green)' : 'var(--rose)' }}>
                        {p.prendaReal ? 'prenda real' : 'sin factura'}
                      </span>
                      {p.estimados.length > 0 && (
                        <span className="pill" style={{ textTransform: 'none', background: 'var(--amber-bg)', color: '#8A5A1E' }}>{p.estimados.join(', ')} estimado{p.estimados.length > 1 ? 's' : ''}</span>
                      )}
                    </div>
                    {p.gananciaStock !== 0 && <div style={{ fontSize: 12, color: 'var(--blue)', marginTop: 6 }}>+ parte de stock: {money(p.gananciaStock)} → al negocio</div>}
                  </div>
                ))}
                {corte.promedios && (
                  <p style={{ ...T.sub, marginTop: 12, lineHeight: 1.5 }}>
                    Promedios usados donde falta el costo real: courier {money(corte.promedios.courierPorPieza)} por prenda
                    {corte.promedios.courierBase ? ` (de ${corte.promedios.courierBase} prendas)` : ' (valor fijo, sin historial)'};
                    empaque y pin {money(corte.promedios.empaquePorPedido)} por pedido
                    {corte.promedios.empaqueBase ? ` (de ${corte.promedios.empaqueBase} pedidos)` : ' (valor fijo)'};
                    envío Servientrega {money(corte.promedios.envio['Servientrega'] ?? 0)}
                    {corte.promedios.envioBase['Servientrega'] ? '' : ' (valor fijo)'}, delivery local {money(corte.promedios.envio['Delivery local'] ?? 0)}
                    {corte.promedios.envioBase['Delivery local'] ? '' : ' (valor fijo)'}.
                  </p>
                )}
              </div>
            )}
          </div>

          {abierto && (
            <>
              <button className="btn btn-primary" disabled={!terminado || cerrando || corte.avisos.length > 0} onClick={cerrar}
                style={{ minHeight: 48, justifyContent: 'center', background: 'var(--text)', color: 'var(--surface)', border: 'none', fontSize: 15 }}>
                {cerrando ? 'Cerrando…' : 'Cerrar corte'}
              </button>
              <p style={{ ...T.sub, margin: '-6px 0 0', textAlign: 'center', lineHeight: 1.5 }}>
                {!terminado ? `Se puede cerrar desde el ${fechaLarga(sumarDias(rango.hasta, 1))}.`
                  : corte.avisos.length > 0 ? 'Carga las facturas que faltan para poder cerrarlo.'
                  : 'Se guarda el resultado y ya no cambia.'}
              </p>
            </>
          )}
          {corte.estado === 'CERRADO' && (
            <div className="card m-pad" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={T.sub}>Cerrado el {corte.fechaCierre?.slice(0, 10)} por {corte.cerradoPor}.</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SocioBox({ nombre, monto }: { nombre: string; monto: number }) {
  return (
    <div style={{ background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6, padding: 14 }}>
      <div style={T.sub}>{nombre}</div>
      <div className="display tabular" style={{ fontSize: 30, fontWeight: 300, marginTop: 4, color: monto < 0 ? 'var(--rose)' : 'var(--green)' }}>{money(monto)}</div>
    </div>
  );
}

function DonacionInput({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  return (
    <div style={{ ...T.row, alignItems: 'center' }}>
      <label htmlFor="donacion">− Donación a ScrubMe</label>
      <input id="donacion" type="number" min={0} step="0.01" inputMode="decimal" className="input tabular" placeholder="0.00"
        value={valor} onChange={e => onChange(e.target.value)} style={{ width: 120, textAlign: 'right' }} />
    </div>
  );
}
// ───────────────────────── SCRUBME EN LA QUINCENA ─────────────────────────

function GrupoLista({ titulo, grupos, signo }: { titulo: string; grupos: GrupoCaja[]; signo: 1 | -1 }) {
  const [abierto, setAbierto] = useState('');
  return (
    <>
      <div style={{ ...T.sub, fontWeight: 600, marginTop: 8 }}>{titulo}</div>
      {grupos.length === 0 && <div style={{ ...T.sub, padding: '6px 0' }}>Nada en esta quincena</div>}
      {grupos.map(g => (
        <div key={g.categoria}>
          <button type="button" onClick={() => setAbierto(abierto === g.categoria ? '' : g.categoria)}
            style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%', boxSizing: 'border-box' }}>
            <Fila label={<>{g.categoria} <span style={{ color: 'var(--text-faint)', fontSize: 12 }}>({g.detalle.length}) {abierto === g.categoria ? '▾' : '▸'}</span></>}
              valor={signo * g.monto} color={signo < 0 ? 'var(--rose)' : undefined} />
          </button>
          {abierto === g.categoria && (
            <div style={{ padding: '0 0 8px 12px' }}>
              {g.detalle.map((d, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: 12, color: 'var(--text-soft)', padding: '3px 0' }}>
                  <span>{fechaCorta(d.fecha)} · {d.ref || '—'}</span>
                  <span className="tabular">{money(d.monto)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}

function PeriodoScrubMe({ caja }: { caja: CajaScrubMe | null }) {
  const p = caja?.periodo;
  return (
    <div className="card m-pad" style={{ padding: 22 }}>
      <h2 className="display" style={{ ...T.h2, marginBottom: 2 }}>ScrubMe en esta quincena</h2>
      <p style={{ ...T.sub, margin: '0 0 10px' }}>Lo que le entró y le salió a la empresa. Sueldos, comisiones y gastos ya no se restan del reparto.</p>
      {!p ? <div style={{ ...T.sub, padding: '10px 0' }}>Calculando…</div> : (
        <>
          <GrupoLista titulo="Entró" grupos={p.entra} signo={1} />
          <GrupoLista titulo="Salió" grupos={p.sale} signo={-1} />
          <Fila label="Resultado de la quincena" valor={p.resultado} fuerte borde color={p.resultado < 0 ? 'var(--rose)' : 'var(--green)'} />
        </>
      )}
    </div>
  );
}

// ───────────────────────── SCRUBME (la caja) ─────────────────────────

function ScrubMeTab({ usuario }: { usuario: string }) {
  const [caja, setCaja] = useState<CajaScrubMe | null>(null);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState(false);
  const [monto, setMonto] = useState('');
  const [fechaIni, setFechaIni] = useState(V3_INICIO);
  const [guardando, setGuardando] = useState(false);
  const [quincena, setQuincena] = useState<{ desde: string; hasta: string } | null>(null);
  const [detalle, setDetalle] = useState<CajaScrubMe | null>(null);

  const cargar = useCallback(() => {
    api.getCajaScrubMe().then(c => { setCaja(c); setError(''); if (!c.configurado) setEditando(true); setFechaIni(c.inicio); })
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudo calcular'));
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    setDetalle(null);
    if (!quincena) return;
    api.getCajaScrubMe(quincena.desde, quincena.hasta).then(setDetalle).catch(() => setDetalle(null));
  }, [quincena]);

  async function guardarInicial() {
    const n = Number(monto);
    if (monto === '' || isNaN(n)) { alert('Escribe el monto con el que empieza ScrubMe'); return; }
    setGuardando(true);
    try { await api.setCajaInicial(n, fechaIni, usuario); setEditando(false); cargar(); }
    catch (e) { alert('No se pudo guardar: ' + (e instanceof Error ? e.message : 'error')); }
    finally { setGuardando(false); }
  }

  if (error) return <Aviso tono="rose">{error}</Aviso>;
  if (!caja) return <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-faint)' }}>Calculando…</div>;

  const caja_ = caja;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {editando ? (
        <div className="card m-pad" style={{ padding: 22 }}>
          <h2 className="display" style={T.h2}>¿Con cuánto empieza ScrubMe?</h2>
          <p style={{ ...T.sub, margin: '0 0 12px', lineHeight: 1.5 }}>
            Suma lo que hay en las cuentas y <strong>resta</strong> lo que se debe en las tarjetas y el reparto que todavía no se han pagado.
            Lo que quede es la plata de la empresa ese día. El stock y los materiales se cuentan aparte.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
            <div>
              <label style={T.label} htmlFor="ini-monto">Monto inicial</label>
              <input id="ini-monto" className="input tabular" type="number" step="0.01" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)}
                placeholder={caja_.configurado ? String(caja_.saldoInicial) : '0.00'} />
            </div>
            <div>
              <label style={T.label} htmlFor="ini-fecha">Desde</label>
              <input id="ini-fecha" className="input" type="date" value={fechaIni} onChange={e => setFechaIni(e.target.value)} />
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <button className="btn btn-primary" onClick={guardarInicial} disabled={guardando} style={{ minHeight: 44 }}>{guardando ? 'Guardando…' : 'Guardar'}</button>
            {caja_.configurado && <button className="btn" onClick={() => setEditando(false)} style={{ minHeight: 44 }}>Cancelar</button>}
          </div>
        </div>
      ) : null}

      <div className="card m-pad" style={{ padding: 22 }}>
        <div style={T.sub}>Dinero de ScrubMe</div>
        <div className="display tabular" style={{ fontSize: 40, fontWeight: 300, color: caja_.dinero < 0 ? 'var(--rose)' : 'var(--text)' }}>{money(caja_.dinero)}</div>
        <div style={{ ...T.sub, marginTop: 2 }}>
          Empezó con {money(caja_.saldoInicial)} el {fechaLarga(caja_.inicio)} · entró {money(caja_.entradas)} · salió {money(caja_.salidas)}
          {!editando && <> · <button type="button" onClick={() => { setMonto(String(caja_.saldoInicial)); setEditando(true); }} style={{ all: 'unset', cursor: 'pointer', textDecoration: 'underline' }}>cambiar inicio</button></>}
        </div>
        <div style={{ marginTop: 14 }}>
          <Fila label={`Stock en bodega (${caja_.piezasBodega} piezas, a su costo)`} valor={caja_.stockBodega} />
          <Fila label={`Stock en camino (${caja_.piezasCamino} piezas)`} valor={caja_.stockCamino} />
          <Fila label="Materiales de empaque" valor={caja_.materiales} />
          <Fila label="Total de ScrubMe" valor={caja_.total} fuerte borde />
        </div>
      </div>

      <div className="card m-pad" style={{ padding: 22 }}>
        <h2 className="display" style={T.h2}>Por quincena</h2>
        {caja_.quincenas.length === 0 && <div style={T.sub}>Empieza el {fechaLarga(caja_.inicio)}.</div>}
        {caja_.quincenas.map(q => {
          const sel = quincena?.desde === q.desde;
          return (
            <div key={q.desde} style={{ borderTop: '1px solid var(--border)' }}>
              <button type="button" onClick={() => setQuincena(sel ? null : { desde: q.desde, hasta: q.hasta })}
                style={{ all: 'unset', cursor: 'pointer', display: 'grid', gridTemplateColumns: '1fr auto', gap: 10, width: '100%', padding: '10px 0', boxSizing: 'border-box' }}>
                <div>
                  <div style={{ fontSize: 14 }}>{fechaCorta(q.desde)} – {fechaLarga(q.hasta)} {sel ? '▾' : '▸'}</div>
                  <div style={T.sub}>entró {money(q.entradas)} · salió {money(q.salidas)}</div>
                </div>
                <span className="tabular" style={{ fontWeight: 600, color: q.resultado < 0 ? 'var(--rose)' : 'var(--green)' }}>{q.resultado >= 0 ? '+' : ''}{money(q.resultado)}</span>
              </button>
              {sel && (
                <div style={{ paddingBottom: 10 }}>
                  {!detalle?.periodo ? <div style={T.sub}>Cargando…</div> : (
                    <>
                      <GrupoLista titulo="Entró" grupos={detalle.periodo.entra} signo={1} />
                      <GrupoLista titulo="Salió" grupos={detalle.periodo.sale} signo={-1} />
                    </>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <p style={{ ...T.sub, marginTop: 12, lineHeight: 1.5 }}>
          Le entra: ventas de pedidos 100% de stock (sin el envío), el costo de las prendas de stock usadas en pedidos con encargo,
          el empaque de esos pedidos y los aportes. Le sale: compras de stock (factura y courier), materiales, comisiones de la vendedora y gastos.
        </p>
      </div>
    </div>
  );
}

// ───────────────────────── GASTOS ─────────────────────────

function GastosTab({ usuario }: { usuario: string }) {
  const [tipo, setTipo] = useState<TipoGasto>('SUELDO');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoy());
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [lista, setLista] = useState<Gasto[] | null>(null);
  const [todo, setTodo] = useState(false);

  const cargar = useCallback(() => {
    const desde = todo ? '' : sumarDias(hoy(), -62);
    api.getGastos(desde, '').then(setLista).catch(() => setLista([]));
  }, [todo]);
  useEffect(() => { cargar(); }, [cargar]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(monto);
    if (!(n > 0)) { alert('Escribe el monto'); return; }
    setGuardando(true);
    try {
      await api.agregarGasto({ tipo, monto: n, fecha, nota: nota.trim() }, usuario);
      setMonto(''); setNota('');
      cargar();
    } catch (err) {
      alert('No se pudo guardar: ' + (err instanceof Error ? err.message : 'error'));
    } finally { setGuardando(false); }
  }
  async function borrar(g: Gasto) {
    if (!confirm(`¿Borrar "${g.tipoNombre}" de ${money(g.monto)} del ${fechaLarga(g.fecha)}?`)) return;
    try { await api.borrarGasto(g.id, usuario); cargar(); }
    catch (err) { alert('No se pudo borrar: ' + (err instanceof Error ? err.message : 'error')); }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <form onSubmit={guardar} className="card m-pad" style={{ padding: 22 }}>
        <h2 className="display" style={T.h2}>Agregar gasto</h2>
        <p style={{ ...T.sub, margin: '0 0 12px' }}>Todos los gastos los paga ScrubMe. Las comisiones de la vendedora y los materiales se cuentan solos.</p>
        <Chips opciones={TIPOS_GASTO} valor={tipo} onChange={setTipo} />
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
          <div>
            <label style={T.label} htmlFor="g-monto">Monto</label>
            <input id="g-monto" className="input tabular" type="number" min={0} step="0.01" inputMode="decimal" value={monto} onChange={e => setMonto(e.target.value)} placeholder="0.00" />
          </div>
          <div>
            <label style={T.label} htmlFor="g-fecha">Fecha</label>
            <input id="g-fecha" className="input" type="date" value={fecha} onChange={e => setFecha(e.target.value)} />
          </div>
        </div>
        <input className="input" style={{ marginTop: 12 }} value={nota} onChange={e => setNota(e.target.value)}
          placeholder={tipo === 'SUELDO' ? 'Ej: ayudó con entregas el 3 y 4 de enero' : tipo === 'TRANSFERENCIA' ? 'Ej: Western Union para pagar la Chase' : 'Nota (opcional)'} />
        <button className="btn btn-primary" type="submit" disabled={guardando} style={{ marginTop: 14, minHeight: 44 }}>
          {guardando ? 'Guardando…' : tipo === 'APORTE' ? 'Guardar aporte' : 'Guardar gasto'}
        </button>
      </form>

      <div className="card m-pad" style={{ padding: 22 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <h2 className="display" style={{ ...T.h2, margin: 0 }}>{todo ? 'Todos los gastos' : 'Últimos 2 meses'}</h2>
          <button className="btn" onClick={() => setTodo(!todo)} style={{ minHeight: 36 }}>{todo ? 'Ver recientes' : 'Ver todos'}</button>
        </div>
        {!lista && <div style={{ ...T.sub, padding: '10px 0' }}>Cargando…</div>}
        {lista && lista.length === 0 && <div style={{ ...T.sub, padding: '10px 0' }}>Todavía no hay gastos.</div>}
        {lista?.map(g => (
          <div key={g.id} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 10, alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ fontSize: 14 }}>{g.tipoNombre}</div>
              <div style={T.sub}>{fechaLarga(g.fecha)}{g.nota ? ` · ${g.nota}` : ''}</div>
            </div>
            <span className="tabular" style={{ fontWeight: 600, color: g.tipo === 'APORTE' ? 'var(--green)' : 'var(--rose)' }}>{g.tipo === 'APORTE' ? '+' : '−'}{money(g.monto)}</span>
            <button className="btn" aria-label="Borrar" onClick={() => borrar(g)} style={{ minHeight: 32, minWidth: 32, padding: 0, justifyContent: 'center' }}>×</button>
          </div>
        ))}
      </div>
    </div>
  );
}
