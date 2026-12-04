import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { StatusBadge, PriorityBadge, fmtDate } from '../components/StatusBadge.jsx';

const Kpi = ({ label, value }) => (
  <div className="card"><div className="text-xs font-semibold uppercase text-slate-500">{label}</div><div className="mt-1 text-3xl font-bold">{value}</div></div>
);

// RF11: el agente ve solo los tickets que tiene asignados
export default function AgenteTickets() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/tickets/assigned').then(setRows).catch(e => setErr(e.message)); }, []);
  if (err) return <div className="card text-red-600">{err}</div>;
  if (!rows) return <div className="card text-slate-500">Cargando…</div>;

  const now = new Date();
  const scores = rows.map(r => r.agentScore).filter(Boolean);
  const kpis = [
    ['Asignados', rows.filter(r => ['Abierto', 'En proceso', 'Resuelto'].includes(r.status)).length],
    ['En proceso', rows.filter(r => r.status === 'En proceso').length],
    ['Resueltos este mes', rows.filter(r => r.resolvedAt && new Date(r.resolvedAt).getMonth() === now.getMonth() && new Date(r.resolvedAt).getFullYear() === now.getFullYear()).length],
    ['Valoración media', scores.length ? (scores.reduce((a, b) => a + b, 0) / scores.length).toFixed(1).replace('.', ',') + ' ★' : '—'],
  ];
  const open = id => navigate('/tickets/' + id);

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Mis tickets</h1>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{kpis.map(([l, v]) => <Kpi key={l} label={l} value={v} />)}</div>
      {rows.length === 0 && <div className="card text-center text-slate-500">No tienes tickets asignados</div>}
      {rows.length > 0 && (<>
        <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{['Código', 'Tema', 'Prioridad', 'Estado', 'Actualizado'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id} onClick={() => open(t.id)} className="cursor-pointer border-b last:border-0 hover:bg-slate-50">
                  <td className="px-3 py-3 font-semibold text-brand">{t.code}</td>
                  <td className="px-3 py-3">{t.topic}</td>
                  <td className="px-3 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-3 py-3"><StatusBadge status={t.status} /></td>
                  <td className="whitespace-nowrap px-3 py-3">{fmtDate(t.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="space-y-3 md:hidden">
          {rows.map(t => (
            <button key={t.id} onClick={() => open(t.id)} className="card block w-full text-left">
              <div className="flex items-center justify-between"><span className="font-semibold text-brand">{t.code}</span><StatusBadge status={t.status} /></div>
              <div className="mt-1 font-medium">{t.topic}</div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500"><PriorityBadge priority={t.priority} /><span>{fmtDate(t.updatedAt)}</span></div>
            </button>
          ))}
        </div>
      </>)}
    </div>
  );
}
