import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { StatusBadge, PriorityBadge, fmtDate } from '../components/StatusBadge.jsx';

const Field = ({ label, children }) => (
  <div><div className="text-xs font-semibold uppercase text-slate-500">{label}</div><div className="mt-0.5">{children}</div></div>
);

// Detalle de solo lectura (mensajes, adjuntos y acciones llegan en la etapa 3)
export default function TicketDetalle() {
  const { id } = useParams();
  const [t, setT] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { setT(null); setErr(''); api('/tickets/' + id).then(setT).catch(e => setErr(e.message)); }, [id]);

  if (err) return <div className="card text-red-600">{err}</div>;
  if (!t) return <div className="card text-slate-500">Cargando…</div>;
  return (
    <div className="space-y-4">
      <Link to="/mis-tickets" className="text-sm text-brand hover:underline">← Volver a mis tickets</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">{t.code}</h1><StatusBadge status={t.status} /><PriorityBadge priority={t.priority} />
      </div>
      <div className="card grid gap-4 sm:grid-cols-2">
        <Field label="Área">{t.department}</Field>
        <Field label="Tema">{t.topic}</Field>
        <Field label="Tipo de solicitud">{t.requestType}</Field>
        <Field label="Responsable">{t.agent}</Field>
        <Field label="Solicitante">{t.requester}</Field>
        <Field label="Creado">{fmtDate(t.createdAt)}</Field>
        <Field label="Orientación recibida">{t.guidanceReceived || '—'}</Field>
        <div className="sm:col-span-2"><Field label="Descripción"><p className="whitespace-pre-wrap">{t.description}</p></Field></div>
        {t.solution && <div className="sm:col-span-2"><Field label="Solución"><p className="whitespace-pre-wrap">{t.solution}</p></Field></div>}
      </div>
      <div className="card">
        <h2 className="mb-3 font-bold">Historial</h2>
        <ol className="space-y-3 border-l-2 border-slate-200 pl-4">
          {t.history.map(h => (
            <li key={h.id} className="relative">
              <span className="absolute -left-[22px] top-1.5 h-3 w-3 rounded-full bg-brand" />
              <div className="text-sm font-semibold">{h.fromStatus ? h.fromStatus + ' → ' : 'Creado como '}{h.toStatus}</div>
              <div className="text-xs text-slate-500">{fmtDate(h.createdAt)} · {h.changedBy}</div>
              {h.note && <div className="text-sm">{h.note}</div>}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
