const COLORS = {
  Abierto: 'bg-blue-100 text-blue-800', 'En proceso': 'bg-amber-100 text-amber-800', Resuelto: 'bg-emerald-100 text-emerald-800',
  Cerrado: 'bg-slate-200 text-slate-700', Cancelado: 'bg-red-100 text-red-800',
};
export const fmtDate = d => new Date(d).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' });

// Tiempo transcurrido legible: «5 min», «3 h», «2 días»
export function ago(d) {
  const m = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 60000));
  if (m < 60) return m + ' min';
  if (m < 1440) return Math.round(m / 60) + ' h';
  const days = Math.round(m / 1440);
  return days + (days === 1 ? ' día' : ' días');
}

export function StatusBadge({ status }) {
  return <span className={'inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (COLORS[status] || 'bg-slate-100')}>{status}</span>;
}
const PRIORITY_COLORS = {
  Baja: 'bg-slate-100 text-slate-600', Media: 'bg-sky-100 text-sky-700', Alta: 'bg-orange-100 text-orange-700', Crítica: 'bg-red-100 text-red-700',
};
export function PriorityBadge({ priority }) {
  return <span className={'inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ' + (PRIORITY_COLORS[priority] || 'bg-slate-100 text-slate-600')}>{priority}</span>;
}
