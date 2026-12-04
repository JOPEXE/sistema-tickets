import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { StatusBadge, PriorityBadge, ago } from '../components/StatusBadge.jsx';

const FINAL = ['Cerrado', 'Cancelado'];
const Chip = ({ on, children, ...p }) => (
  <button {...p} className={'rounded-full border px-3 py-1 text-sm font-medium ' + (on ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50')}>{children}</button>
);

// RF10: el administrador ve todos los tickets (críticos primero) y asigna un agente
export default function AdminTickets() {
  const [rows, setRows] = useState(null);
  const [agents, setAgents] = useState([]);
  const [deps, setDeps] = useState([]);
  const [chip, setChip] = useState('todos'); // todos | sin | criticos
  const [dep, setDep] = useState('');
  const [err, setErr] = useState('');

  const load = () => {
    const q = new URLSearchParams();
    if (chip === 'sin') q.set('unassigned', '1');
    if (dep) q.set('departmentId', dep);
    return api('/tickets?' + q).then(setRows).catch(e => setErr(e.message));
  };
  useEffect(() => { load(); }, [chip, dep]);
  useEffect(() => {
    api('/agents').then(setAgents).catch(e => setErr(e.message));
    api('/catalog').then(setDeps).catch(() => {});
  }, []);

  const shown = rows && (chip === 'criticos' ? rows.filter(t => t.priority === 'Crítica') : rows);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Tickets</h1>
      <div className="flex flex-wrap items-center gap-2">
        <Chip on={chip === 'todos'} onClick={() => setChip('todos')}>Todos</Chip>
        <Chip on={chip === 'sin'} onClick={() => setChip('sin')}>Sin asignar</Chip>
        <Chip on={chip === 'criticos'} onClick={() => setChip('criticos')}>Críticos</Chip>
        <select className="input !w-auto" aria-label="Departamento" value={dep} onChange={e => setDep(e.target.value)}>
          <option value="">Todos los departamentos</option>
          {deps.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </div>
      {err && <div className="card text-red-600">{err}</div>}
      {!err && !shown && <div className="card text-slate-500">Cargando…</div>}
      {shown && shown.length === 0 && <div className="card text-center text-slate-500">No hay tickets con estos filtros</div>}
      {shown && shown.map(t => <Fila key={t.id} t={t} agents={agents} reload={load} />)}
    </div>
  );
}

function Fila({ t, agents, reload }) {
  const [agentId, setAgentId] = useState(t.agentId || '');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const final = FINAL.includes(t.status);
  const assign = async () => {
    setBusy(true); setMsg('');
    try { await api(`/tickets/${t.id}/assign`, { method: 'PATCH', body: { agentId: Number(agentId) } }); await reload(); }
    catch (e) { setMsg(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="card space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Link to={'/tickets/' + t.id} className="font-semibold text-brand hover:underline">{t.code}</Link>
        <PriorityBadge priority={t.priority} /><StatusBadge status={t.status} />
        <span className="text-sm text-slate-500">{t.department}</span>
      </div>
      <div>
        <div className="font-medium">{t.topic}</div>
        <p className="line-clamp-2 text-sm text-slate-600">{t.description}</p>
      </div>
      <div className="text-xs text-slate-500">
        {t.status} hace {ago(t.status === 'Abierto' ? t.createdAt : t.updatedAt)} · {t.requestType} · {t.requester} · Responsable: {t.agent || 'Sin asignar'}
      </div>
      {!final && (
        <div className="flex flex-wrap items-center gap-2">
          <select className="input !w-auto" aria-label={'Agente para ' + t.code} value={agentId} onChange={e => setAgentId(e.target.value)}>
            <option value="">Elige un agente</option>
            {agents.map(a => <option key={a.id} value={a.id}>{a.name}{a.department ? ' · ' + a.department : ''}</option>)}
          </select>
          <button className="btn" disabled={busy || !agentId || Number(agentId) === t.agentId} onClick={assign}>Asignar</button>
          {msg && <span role="alert" className="text-sm text-red-600">{msg}</span>}
        </div>
      )}
    </div>
  );
}
