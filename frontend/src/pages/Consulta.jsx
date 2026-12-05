import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, openProtected } from '../api.js';
import { useAuth } from '../auth.jsx';

const START = { step: 'dept', dept: null, cat: null, topic: null, guidance: '', mine: false };
const GUIDANCE = { texto: 'Texto', guia: 'Guía', pdf: 'PDF' };

const Box = ({ label, children }) => (
  <div className="rounded-lg border border-slate-200 bg-mist p-3">
    <div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
    <div className="mt-0.5 font-medium text-navy">{children}</div>
  </div>
);
const Option = ({ onClick, children, highlight }) => (
  <button onClick={onClick}
    className={'w-full rounded-xl border p-4 text-left font-medium transition hover:border-brand hover:bg-blue-50 ' + (highlight ? 'border-brand bg-blue-50' : 'border-slate-200 bg-white')}>
    {children}
  </button>
);

// RF03–RF08: asistente de autogestión
export default function Consulta() {
  const { user } = useAuth();
  const [catalog, setCatalog] = useState(null);
  const [err, setErr] = useState('');
  const [s, setS] = useState(START);
  const [stack, setStack] = useState([]); // pasos anteriores, para «Volver»
  const [created, setCreated] = useState(null);
  const go = patch => { setStack(st => [...st, s]); setS({ ...s, ...patch }); };
  const back = () => { if (stack.length) { setS(stack[stack.length - 1]); setStack(stack.slice(0, -1)); } };
  const reset = () => { setS(START); setStack([]); setCreated(null); setErr(''); };

  useEffect(() => { api('/catalog').then(setCatalog).catch(e => setErr(e.message)); }, []);

  const dept = catalog?.find(d => d.id === s.dept);
  const cat = dept?.categories.find(c => c.name === s.cat);
  const topic = cat?.topics.find(t => t.id === s.topic);
  const sorted = catalog ? [...catalog].sort((a, b) => (b.id === user.departmentId) - (a.id === user.departmentId) || a.id - b.id) : [];
  const mine = sorted.filter(d => d.id === user.departmentId), others = sorted.filter(d => d.id !== user.departmentId);

  return (
    <div>
      <h1 className="mb-1 text-2xl font-bold">Asistente de autogestión</h1>
      <div className="card mt-3 space-y-4">
        {/* RF04: siempre visibles */}
        <div className="flex flex-wrap gap-2 border-b pb-3">
          <button className="btn-sec" onClick={back} disabled={!stack.length || !!created}>← Volver</button>
          <button className="btn-sec" onClick={reset}>Inicio</button>
          <button className="btn-sec" onClick={reset}>Cancelar</button>
        </div>
        {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
        {!catalog && !err && <p className="text-slate-500">Cargando…</p>}

        {catalog && !created && s.step === 'dept' && (<>
          <p className="text-lg">Hola, {user.name}. ¿Con qué área necesitas ayuda hoy?</p>
          {mine.length > 0 && <>
            <div className="text-xs font-semibold uppercase text-slate-500">Tu departamento</div>
            {mine.map(d => <Option key={d.id} highlight onClick={() => go({ step: 'cat', dept: d.id })}>{d.icon} {d.name}</Option>)}
          </>}
          <div className="text-xs font-semibold uppercase text-slate-500">Otras áreas</div>
          <div className="grid gap-2 sm:grid-cols-2">
            {others.map(d => <Option key={d.id} onClick={() => go({ step: 'cat', dept: d.id })}>{d.icon} {d.name}</Option>)}
          </div>
        </>)}

        {dept && !created && s.step === 'cat' && (<>
          <p className="text-lg">{dept.icon} {dept.name}: elige una categoría</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {dept.categories.map(c => <Option key={c.name} onClick={() => go({ step: 'topic', cat: c.name })}>{c.name}</Option>)}
          </div>
          <Option onClick={() => go({ step: 'form', mine: true, guidance: 'Mi problema no aparece' })}>Mi problema no aparece</Option>
        </>)}

        {cat && !created && s.step === 'topic' && (<>
          <p className="text-lg">{cat.name}: elige un tema</p>
          {cat.topics.map(t => (
            <Option key={t.id} onClick={() => t.isCritical
              ? go({ step: 'form', topic: t.id, guidance: 'Sin orientación (tema crítico)' })
              : go({ step: 'answer', topic: t.id })}>
              {t.title} {t.isCritical && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">Crítico</span>}
            </Option>
          ))}
          <Option onClick={() => go({ step: 'form', mine: true, guidance: 'Mi problema no aparece' })}>Mi problema no aparece</Option>
        </>)}

        {topic && !created && s.step === 'answer' && (
          <Answer topic={topic} onYes={() => go({ step: 'resolved' })}
            onNo={() => go({ step: 'form', guidance: `${GUIDANCE[topic.answerType]} (no resolvió)` })} />
        )}

        {s.step === 'resolved' && (
          <div className="space-y-3 text-center">
            <p className="text-lg font-semibold text-emerald-700">¡Listo! Consulta registrada como resuelta.</p>
            <button className="btn" onClick={reset}>Nueva consulta</button>
          </div>
        )}

        {dept && !created && s.step === 'form' && (
          <Derivation dept={dept} topic={topic} guidance={s.guidance} onCreated={setCreated} onCancel={reset} />
        )}

        {created && (
          <div className="space-y-3 text-center">
            <p className="text-lg font-semibold text-emerald-700">Ticket creado: {created.code}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/mis-tickets" className="btn">Ver mis tickets</Link>
              <button className="btn-sec" onClick={reset}>Nueva consulta</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// RF05: respuesta del tema y pregunta de resolución
function Answer({ topic, onYes, onNo }) {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const yes = async () => {
    setBusy(true); setErr('');
    try { await api('/interactions/resolved', { method: 'POST', body: { topicId: topic.id } }); onYes(); }
    catch (e) { setErr(e.message); setBusy(false); }
  };
  const pdf = () => openProtected(topic.pdfUrl).catch(e => setErr(e.message));
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold">{topic.title}</h2>
      <p className="whitespace-pre-wrap">{topic.answer}</p>
      {topic.answerType === 'guia' && (
        <ol className="list-decimal space-y-1 pl-6">{topic.steps.map((st, i) => <li key={i}>{st}</li>)}</ol>
      )}
      {topic.answerType === 'pdf' && topic.pdfUrl && <button className="btn" onClick={pdf}>Abrir documento PDF</button>}
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <div className="border-t pt-4">
        <p className="mb-2 font-semibold">¿Se resolvió tu consulta?</p>
        <div className="flex gap-2">
          <button className="btn" disabled={busy} onClick={yes}>Sí</button>
          <button className="btn-sec" disabled={busy} onClick={onNo}>No</button>
        </div>
      </div>
    </div>
  );
}

// RF06–RF08: derivación a atención humana
function Derivation({ dept, topic, guidance, onCreated, onCancel }) {
  const critical = !!topic?.isCritical;
  const [key] = useState(() => crypto.randomUUID()); // clave de idempotencia por formulario
  const [dups, setDups] = useState([]);
  const [description, setDescription] = useState('');
  const [requestType, setRequestType] = useState('Incidencia');
  const [priority, setPriority] = useState(critical ? 'Crítica' : 'Media');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (topic) api('/tickets/duplicates?topicId=' + topic.id).then(setDups).catch(() => {});
  }, [topic?.id]);

  const submit = async e => {
    e.preventDefault();
    if (!description.trim()) return setErr('Describe tu problema');
    setBusy(true); setErr('');
    try {
      const t = await api('/tickets', {
        method: 'POST', headers: { 'Idempotency-Key': key },
        body: { topicId: topic?.id ?? null, departmentId: dept.id, guidanceReceived: guidance, description: description.trim(), requestType, priority },
      });
      onCreated(t);
    } catch (e2) { setErr(e2.message); setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <h2 className="text-lg font-bold">Derivar a atención humana</h2>
      <div className="grid gap-2 sm:grid-cols-3">
        <Box label="Área">{dept.name}</Box>
        <Box label="Tema">{topic ? topic.title : 'Mi problema no aparece'}</Box>
        <Box label="Orientación recibida">{guidance}</Box>
      </div>
      {dups.length > 0 && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Posible duplicado. Ya tienes un ticket abierto sobre este tema: {dups.map(d => `${d.code} · ${d.status}`).join(', ')}. Puedes crear uno nuevo igualmente.
        </div>
      )}
      <label className="block">
        <span className="font-semibold">Describe tu problema</span>
        <textarea className="input mt-1 min-h-32" maxLength={2000} value={description} onChange={e => setDescription(e.target.value)} />
        <span className="text-xs text-slate-500">Incluye fechas, montos o mensajes de error si los tienes.</span>
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="font-semibold">Tipo de solicitud</span>
          <select className="input mt-1" value={requestType} onChange={e => setRequestType(e.target.value)}>
            <option>Incidencia</option><option>Solicitud de servicio</option>
          </select></label>
        <label className="block"><span className="font-semibold">Prioridad</span>
          <select className="input mt-1" value={priority} disabled={critical} onChange={e => setPriority(e.target.value)}>
            <option>Baja</option><option>Media</option><option>Alta</option><option>Crítica</option>
          </select>
          {critical && <span className="text-xs text-slate-500">Los temas críticos siempre tienen prioridad Crítica.</span>}</label>
      </div>
      {err && <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{err}</div>}
      <div className="flex gap-2">
        <button className="btn" disabled={busy}>{busy ? 'Enviando…' : 'Crear ticket'}</button>
        <button type="button" className="btn-sec" onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  );
}
