import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, downloadProtected, uploadFile } from '../api.js';
import { ROLE_LABEL, useAuth } from '../auth.jsx';
import { StatusBadge, PriorityBadge, fmtDate } from '../components/StatusBadge.jsx';

const Field = ({ label, children }) => (
  <div><div className="text-xs font-semibold uppercase text-slate-500">{label}</div><div className="mt-0.5">{children}</div></div>
);
const Err = ({ children }) => (children ? <p role="alert" className="text-sm text-red-600">{children}</p> : null);
const kb = n => (n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1024 / 1024).toFixed(1) + ' MB');

// Selector de 1 a 5 estrellas
function Stars({ label, value, onChange }) {
  return (
    <div>
      <div className="text-sm font-semibold">{label}</div>
      <div className="mt-1 flex gap-1" role="radiogroup" aria-label={label}>
        {[1, 2, 3, 4, 5].map(n => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={n + ' de 5'} onClick={() => onChange(value === n ? null : n)}
            className={'text-3xl leading-none ' + (n <= (value || 0) ? 'text-amber-400' : 'text-slate-300')}>★</button>
        ))}
      </div>
    </div>
  );
}

// RF10–RF16: detalle con mensajes, adjuntos, acciones según estado y valoración
export default function TicketDetalle() {
  const { id } = useParams();
  const { user } = useAuth();
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/tickets/' + id).then(setT).catch(e => setErr(e.message));
  useEffect(() => { setT(null); setErr(''); load(); }, [id]);

  if (err && !t) return <div className="card text-red-600">{err}</div>;
  if (!t) return <div className="card text-slate-500">Cargando…</div>;
  const can = a => t.allowedActions.includes(a);
  const back = user.role === 'administrador' ? ['/admin/tickets', 'Volver a tickets'] : ['/mis-tickets', 'Volver a mis tickets'];
  const hint = t.status === 'Resuelto' ? (user.role === 'solicitante' ? ' · espera tu confirmación' : ' · espera la confirmación del solicitante') : '';

  return (
    <div className="space-y-4">
      <Link to={back[0]} className="text-sm text-brand hover:underline">← {back[1]}</Link>
      <div>
        <div className="text-sm font-semibold text-slate-500">{t.code}</div>
        <h1 className="text-2xl font-bold">{t.topic}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <StatusBadge status={t.status} /><PriorityBadge priority={t.priority} />
          {hint && <span className="text-sm text-slate-600">{t.status}{hint}</span>}
        </div>
      </div>

      <Acciones t={t} can={can} reload={load} />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="card space-y-3">
            <Field label="Descripción"><p className="whitespace-pre-wrap">{t.description}</p></Field>
            {t.guidanceReceived && <Field label="Orientación recibida">{t.guidanceReceived}</Field>}
          </div>
          {t.solution && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
              <div className="text-xs font-semibold uppercase text-emerald-800">Solución</div>
              <p className="mt-1 whitespace-pre-wrap">{t.solution}</p>
            </div>
          )}
          <Mensajes t={t} can={can} reload={load} />
          <Adjuntos t={t} can={can} reload={load} />
          {can('feedback') && <Valoracion t={t} reload={load} />}
          {t.feedback && <ValoracionVista f={t.feedback} />}
        </div>

        <aside className="card h-fit space-y-4">
          <Field label="Responsable">{t.agent}</Field>
          <Field label="Área · Tema">{t.department} · {t.topic}</Field>
          <Field label="Prioridad"><PriorityBadge priority={t.priority} /></Field>
          <Field label="Tipo">{t.requestType}</Field>
          <Field label="Solicitante">{t.requester}</Field>
          <Field label="Creado">{fmtDate(t.createdAt)}</Field>
          <div>
            <div className="mb-2 text-xs font-semibold uppercase text-slate-500">Historial</div>
            <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
              {t.history.map(h => (
                <li key={h.id} className="relative">
                  <span className="absolute -left-[22px] top-1.5 h-3 w-3 rounded-full bg-brand" />
                  <div className="text-sm font-semibold">{h.note ? h.note : (h.fromStatus ? h.fromStatus + ' → ' : 'Creado como ') + h.toStatus}</div>
                  <div className="text-xs text-slate-500">{fmtDate(h.createdAt)} · {h.changedBy}</div>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}

// Solo muestra los botones que el backend declara válidos (allowedActions)
function Acciones({ t, can, reload }) {
  const [mode, setMode] = useState(null); // 'resolve' | 'cancel'
  const [solution, setSolution] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!['start', 'resolve', 'confirm', 'cancel'].some(can)) return null;

  const run = async (action, body) => {
    setBusy(true); setErr('');
    try { await api(`/tickets/${t.id}/${action}`, { method: 'POST', body }); setMode(null); setSolution(''); await reload(); }
    catch (e) { setErr(e.message); } finally { setBusy(false); }
  };

  return (
    <div className="card space-y-3">
      <div className="flex flex-wrap gap-2">
        {can('start') && <button className="btn" disabled={busy} onClick={() => run('start')}>Comenzar atención</button>}
        {can('resolve') && mode !== 'resolve' && <button className="btn" onClick={() => setMode('resolve')}>Marcar como resuelto</button>}
        {can('confirm') && <button className="btn" disabled={busy} onClick={() => run('confirm')}>Confirmar solución</button>}
        {can('cancel') && mode !== 'cancel' && <button className="btn-sec" onClick={() => setMode('cancel')}>Cancelar ticket</button>}
      </div>
      {mode === 'resolve' && (
        <form className="space-y-2" onSubmit={e => { e.preventDefault(); run('resolve', { solution }); }}>
          <label className="block text-sm font-semibold" htmlFor="solution">Solución</label>
          <textarea id="solution" className="input" rows={4} required maxLength={4000} value={solution} onChange={e => setSolution(e.target.value)} placeholder="Describe cómo se resolvió" />
          <div className="flex gap-2">
            <button className="btn" disabled={busy || !solution.trim()}>Guardar y marcar como resuelto</button>
            <button type="button" className="btn-sec" onClick={() => setMode(null)}>Volver</button>
          </div>
        </form>
      )}
      {mode === 'cancel' && (
        <div role="alertdialog" aria-label="Confirmar cancelación" className="rounded-lg border border-red-200 bg-red-50 p-4">
          <p className="font-semibold">¿Seguro que quieres cancelar este ticket?</p>
          <p className="text-sm text-slate-600">Esta acción no se puede deshacer.</p>
          <div className="mt-3 flex gap-2">
            <button className="btn !bg-red-600" disabled={busy} onClick={() => run('cancel')}>Sí, cancelar ticket</button>
            <button className="btn-sec" onClick={() => setMode(null)}>No, volver</button>
          </div>
        </div>
      )}
      <Err>{err}</Err>
    </div>
  );
}

// RF12
function Mensajes({ t, can, reload }) {
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const send = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/tickets/${t.id}/messages`, { method: 'POST', body: { body } }); setBody(''); await reload(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">Mensajes</h2>
      {t.messages.length === 0 && <p className="text-sm text-slate-500">Aún no hay mensajes.</p>}
      <ul className="space-y-3">
        {t.messages.map(m => (
          <li key={m.id} className="rounded-lg bg-slate-50 p-3">
            <div className="text-xs text-slate-500"><span className="font-semibold text-slate-700">{m.author}</span> · {ROLE_LABEL[m.authorRole]} · {fmtDate(m.createdAt)}</div>
            <p className="mt-1 whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ul>
      {can('message') && (
        <form onSubmit={send} className="space-y-2">
          <textarea className="input" rows={3} maxLength={2000} value={body} onChange={e => setBody(e.target.value)} placeholder="Escribe un mensaje" aria-label="Mensaje" />
          <Err>{err}</Err>
          <button className="btn" disabled={busy || !body.trim()}>Enviar</button>
        </form>
      )}
    </div>
  );
}

// RF13
function Adjuntos({ t, can, reload }) {
  const { user } = useAuth();
  const input = useRef(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = async e => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    setErr('');
    if (file.size > 5 * 1024 * 1024) return setErr('El archivo supera el máximo de 5 MB');
    setBusy(true);
    try { await uploadFile(`/tickets/${t.id}/attachments`, file); await reload(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  const download = a => downloadProtected(`/attachments/${a.id}/download`, a.name).catch(x => setErr(x.message));
  const remove = async a => {
    if (!window.confirm(`¿Eliminar «${a.name}»? Esta acción no se puede deshacer.`)) return;
    setErr(''); setBusy(true);
    try { await api(`/tickets/${t.id}/attachments/${a.id}`, { method: 'DELETE' }); await reload(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <div className="card space-y-3">
      <h2 className="font-bold">Adjuntos</h2>
      {t.attachments.length === 0 && <p className="text-sm text-slate-500">Sin adjuntos.</p>}
      <ul className="divide-y">
        {t.attachments.map(a => (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2 text-sm">
            <div className="min-w-0"><div className="truncate font-medium">{a.name}</div><div className="text-xs text-slate-500">{kb(a.size)} · {a.uploadedBy} · {fmtDate(a.createdAt)}</div></div>
            <div className="flex shrink-0 gap-2">
              <button className="btn-sec !px-3 !py-1 text-sm" onClick={() => download(a)}>Descargar</button>
              {can('attach') && a.uploadedById === user.id && (
                <button className="btn-sec !px-3 !py-1 text-sm !text-red-700" disabled={busy} onClick={() => remove(a)} aria-label={`Eliminar ${a.name}`}>Eliminar</button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {can('attach') && (<>
        <input ref={input} type="file" accept=".png,.jpg,.jpeg,.pdf" className="hidden" onChange={pick} />
        <button className="btn-sec" disabled={busy} onClick={() => input.current.click()}>{busy ? 'Subiendo…' : 'Adjuntar archivo'}</button>
        <p className="text-xs text-slate-500">png, jpg o pdf, hasta 5 MB.</p>
      </>)}
      <Err>{err}</Err>
    </div>
  );
}

// RF16: se muestra una sola vez; «Omitir» la oculta en este navegador
function Valoracion({ t, reload }) {
  const key = 'sts_skip_fb_' + t.id;
  const [skipped, setSkipped] = useState(!!localStorage.getItem(key));
  const [bot, setBot] = useState(null);
  const [agent, setAgent] = useState(null);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (skipped) return null;
  const send = async e => {
    e.preventDefault(); setBusy(true); setErr('');
    try { await api(`/tickets/${t.id}/feedback`, { method: 'POST', body: { botScore: bot, agentScore: agent, comment } }); await reload(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={send} className="card space-y-3">
      <h2 className="font-bold">¿Cómo fue tu experiencia?</h2>
      <Stars label="Asistente" value={bot} onChange={setBot} />
      <Stars label="Atención del agente" value={agent} onChange={setAgent} />
      <textarea className="input" rows={2} maxLength={1000} value={comment} onChange={e => setComment(e.target.value)} placeholder="Comentario (opcional)" aria-label="Comentario" />
      <Err>{err}</Err>
      <div className="flex gap-2">
        <button className="btn" disabled={busy || (!bot && !agent && !comment.trim())}>Enviar valoración</button>
        <button type="button" className="btn-sec" onClick={() => { localStorage.setItem(key, '1'); setSkipped(true); }}>Omitir</button>
      </div>
    </form>
  );
}

function ValoracionVista({ f }) {
  const stars = n => (n ? '★'.repeat(n) + '☆'.repeat(5 - n) : '—');
  return (
    <div className="card space-y-1 text-sm">
      <h2 className="font-bold">Valoración</h2>
      <div>Asistente: <span className="text-amber-500">{stars(f.botScore)}</span></div>
      <div>Atención del agente: <span className="text-amber-500">{stars(f.agentScore)}</span></div>
      {f.comment && <p className="whitespace-pre-wrap">{f.comment}</p>}
    </div>
  );
}
