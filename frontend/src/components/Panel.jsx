import { useEffect, useState } from 'react';
import { api } from '../api.js';

const ESTADOS = ['Abierto', 'En Proceso', 'Resuelto', 'Cerrado'];
const PRIORIDADES = ['Baja', 'Media', 'Alta', 'Crítica'];
const fecha = d => new Date(d).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

export default function Panel({ admin }) {
  const [tickets, setTickets] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/tickets').then(setTickets).catch(e => setErr(e.message)); }, []);

  const update = async (id, patch) => {
    try { const t = await api('/tickets/' + id, { method: 'PATCH', body: patch }); setTickets(l => l.map(x => (x.id === id ? t : x))); }
    catch (e) { setErr(e.message); }
  };
  if (!tickets) return <p className="text-slate-500">{err || 'Cargando…'}</p>;

  return (
    <div className="space-y-4">
      <h2 className="font-serif text-2xl font-bold">{admin ? 'Panel de administración' : 'Mis tickets'}</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {ESTADOS.map(e => <div key={e} className="card !p-3"><b className="font-serif text-2xl">{tickets.filter(t => t.status === e).length}</b><div className="text-sm text-slate-500">{e}</div></div>)}
      </div>
      {err && <p role="alert" className="text-sm text-coral">{err}</p>}
      {!tickets.length ? <div className="card text-center text-slate-500">Aún no hay tickets. Se crean cuando el asistente no resuelve una consulta.</div> : (
        <div className="card overflow-x-auto !p-0">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="text-left text-slate-500"><tr>{['ID', 'Fecha', admin && 'Usuario', 'Contexto', 'Prioridad', 'Estado'].filter(Boolean).map(h => <th key={h} className="p-3">{h}</th>)}</tr></thead>
            <tbody>
              {tickets.map(t => (
                <tr key={t.id} className="border-t border-slate-100 align-top">
                  <td className="p-3 font-bold">{t.code}</td><td className="p-3">{fecha(t.createdAt)}</td>
                  {admin && <td className="p-3">{t.username}</td>}
                  <td className="p-3">{t.department} › {t.topic}{t.description && <div className="text-slate-500">{t.description}</div>}</td>
                  {[['priority', PRIORIDADES], ['status', ESTADOS]].map(([k, vals]) => (
                    <td key={k} className="p-3">
                      {admin ? <select className="input !w-auto !py-1" aria-label={k + ' de ' + t.code} value={t[k]} onChange={e => update(t.id, { [k]: e.target.value })}>{vals.map(v => <option key={v}>{v}</option>)}</select>
                        : <span className="rounded-full bg-mist px-3 py-0.5">{t[k]}</span>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
