import { useEffect, useState } from 'react';
import { api } from '../api.js';

const num = v => (v === null || v === undefined ? '—' : String(v).replace('.', ','));
const hours = h => (h === null ? '—' : h < 1 ? Math.round(h * 60) + ' min' : num(Math.round(h * 10) / 10) + ' h');
const Kpi = ({ label, value, sub }) => (
  <div className="card"><div className="text-xs font-semibold uppercase text-slate-500">{label}</div>
    <div className="mt-1 text-3xl font-bold">{value}</div>{sub && <div className="text-xs text-slate-500">{sub}</div>}</div>
);
const Bar = ({ pct }) => (
  <div className="flex items-center gap-2">
    <div className="h-2 w-24 rounded-full bg-slate-200"><div className="h-2 rounded-full bg-brand" style={{ width: pct + '%' }} /></div>
    <span>{num(pct)}%</span>
  </div>
);

// RF17: indicadores por departamento
export default function Indicadores() {
  const [dep, setDep] = useState('');
  const [all, setAll] = useState([]); // departamentos para el selector
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    setErr('');
    api('/metrics' + (dep ? '?departmentId=' + dep : '')).then(r => { setD(r); if (!dep) setAll(r.departments); }).catch(e => setErr(e.message));
  }, [dep]);

  const tot = d?.total;
  const scores = tot ? [tot.avgBotScore, tot.avgAgentScore].filter(v => v !== null) : [];
  const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length * 10) / 10 : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Indicadores</h1>
        <select className="input !w-auto" aria-label="Departamento" value={dep} onChange={e => setDep(e.target.value)}>
          <option value="">Todos</option>
          {all.map(x => <option key={x.departmentId} value={x.departmentId}>{x.department}</option>)}
        </select>
      </div>
      {err && <div className="card text-red-600">{err}</div>}
      {!err && !d && <div className="card text-slate-500">Cargando…</div>}
      {d && (<>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Kpi label="% autogestión" value={num(tot.selfServicePct) + '%'} sub={`${tot.resolved} resueltas de ${tot.finished} consultas`} />
          <Kpi label="Tickets abiertos" value={tot.tickets['Abierto'] + tot.tickets['En proceso']} sub={`${tot.tickets['Resuelto']} esperando confirmación`} />
          <Kpi label="Tiempo promedio de resolución" value={hours(tot.avgResolutionHours)} />
          <Kpi label="Valoración media" value={avg === null ? '—' : num(avg) + ' ★'} sub={`Asistente ${num(tot.avgBotScore)} · Agente ${num(tot.avgAgentScore)}`} />
        </div>
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
              <tr>{['Departamento', 'Consultas', 'Autogestión', 'Abierto', 'En proceso', 'Resuelto', 'Cerrado', 'Cancelado', 'Tiempo prom.', 'Asistente', 'Agente'].map(h => <th key={h} className="whitespace-nowrap px-3 py-3">{h}</th>)}</tr>
            </thead>
            <tbody>
              {[...d.departments, d.total].map((x, i, a) => (
                <tr key={x.department} className={'border-b last:border-0 ' + (i === a.length - 1 ? 'bg-slate-50 font-semibold' : '')}>
                  <td className="whitespace-nowrap px-3 py-3">{x.department}</td>
                  <td className="px-3 py-3">{x.finished}</td>
                  <td className="px-3 py-3"><Bar pct={x.selfServicePct} /></td>
                  {['Abierto', 'En proceso', 'Resuelto', 'Cerrado', 'Cancelado'].map(s => <td key={s} className="px-3 py-3">{x.tickets[s]}</td>)}
                  <td className="whitespace-nowrap px-3 py-3">{hours(x.avgResolutionHours)}</td>
                  <td className="px-3 py-3">{num(x.avgBotScore)}</td>
                  <td className="px-3 py-3">{num(x.avgAgentScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>)}
    </div>
  );
}
