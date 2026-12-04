import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { StatusBadge, PriorityBadge, fmtDate } from '../components/StatusBadge.jsx';
import Placeholder from './Placeholder.jsx';

// RF09: el solicitante ve solo sus tickets
export default function MisTickets() {
  const { user } = useAuth();
  if (user.role !== 'solicitante') return <Placeholder title="Mis tickets" />;
  return <Lista />;
}

function Lista() {
  const navigate = useNavigate();
  const [rows, setRows] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/tickets/mine').then(setRows).catch(e => setErr(e.message)); }, []);
  const open = id => navigate('/tickets/' + id);

  return (
    <div>
      <h1 className="mb-4 text-2xl font-bold">Mis tickets</h1>
      {err && <div className="card text-red-600">{err}</div>}
      {!err && !rows && <div className="card text-slate-500">Cargando…</div>}
      {rows && rows.length === 0 && (
        <div className="card text-center text-slate-500">
          <p>Aún no tienes tickets</p>
          <Link to="/consulta" className="btn mt-3 inline-block">Nueva consulta</Link>
        </div>
      )}
      {rows && rows.length > 0 && (<>
        {/* Tabla en pantallas medianas y grandes */}
        <div className="card hidden overflow-x-auto p-0 md:block">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{['Código', 'Tema', 'Área', 'Estado', 'Prioridad', 'Responsable', 'Fecha'].map(h => <th key={h} className="px-3 py-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(t => (
                <tr key={t.id} onClick={() => open(t.id)} className="cursor-pointer border-b last:border-0 hover:bg-slate-50">
                  <td className="px-3 py-3 font-semibold text-brand">{t.code}</td>
                  <td className="px-3 py-3">{t.topic}</td>
                  <td className="px-3 py-3">{t.department}</td>
                  <td className="px-3 py-3"><StatusBadge status={t.status} /></td>
                  <td className="px-3 py-3"><PriorityBadge priority={t.priority} /></td>
                  <td className="px-3 py-3">{t.agent}</td>
                  <td className="whitespace-nowrap px-3 py-3">{fmtDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {/* Tarjetas en celular */}
        <div className="space-y-3 md:hidden">
          {rows.map(t => (
            <button key={t.id} onClick={() => open(t.id)} className="card block w-full text-left">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-brand">{t.code}</span><StatusBadge status={t.status} />
              </div>
              <div className="mt-1 font-medium">{t.topic}</div>
              <div className="text-sm text-slate-500">{t.department} · {t.agent}</div>
              <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                <PriorityBadge priority={t.priority} /><span>{fmtDate(t.createdAt)}</span>
              </div>
            </button>
          ))}
        </div>
      </>)}
    </div>
  );
}
