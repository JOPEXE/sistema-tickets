import { useEffect, useState } from 'react';
import { api } from '../api.js';

const NOMBRES = { login: 'Inicio de sesión', resuelto_bot: 'Resuelto por el bot', derivado_ticket: 'Derivado a ticket', ticket_actualizado: 'Ticket actualizado' };

export default function Log() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/interactions').then(setData).catch(e => setErr(e.message)); }, []);
  if (!data) return <p className="text-slate-500">{err || 'Cargando…'}</p>;
  return (
    <div className="space-y-4">
      <h2 className="font-serif text-2xl font-bold">Registro de interacciones</h2>
      <div className="grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="card !p-3"><b className="font-serif text-2xl">{data.summary.resueltas}</b><div className="text-sm text-slate-500">Resueltas por el bot</div></div>
        <div className="card !p-3"><b className="font-serif text-2xl">{data.summary.derivadas}</b><div className="text-sm text-slate-500">Derivadas a ticket</div></div>
      </div>
      <div className="card overflow-x-auto !p-0">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-left text-slate-500"><tr><th className="p-3">Fecha</th><th className="p-3">Usuario</th><th className="p-3">Evento</th><th className="p-3">Detalle</th></tr></thead>
          <tbody>{data.items.map(i => (
            <tr key={i.id} className="border-t border-slate-100">
              <td className="p-3">{new Date(i.createdAt).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })}</td>
              <td className="p-3">{i.username}</td><td className="p-3">{NOMBRES[i.type] || i.type}</td>
              <td className="p-3">{i.department ? `${i.department} › ${i.topic}` : i.detail}</td>
            </tr>))}</tbody>
        </table>
      </div>
    </div>
  );
}
