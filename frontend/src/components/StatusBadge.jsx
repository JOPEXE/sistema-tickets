const COLORS = {
  Abierto: 'bg-blue-100 text-blue-800', 'En proceso': 'bg-amber-100 text-amber-800', Resuelto: 'bg-emerald-100 text-emerald-800',
  Cerrado: 'bg-slate-200 text-slate-700', Cancelado: 'bg-red-100 text-red-800',
};
export const fmtDate = d => new Date(d).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

export function StatusBadge({ status }) {
  return <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (COLORS[status] || 'bg-slate-100')}>{status}</span>;
}
export function PriorityBadge({ priority }) {
  return <span className={'inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (priority === 'Crítica' ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600')}>{priority}</span>;
}
