import { pool } from '../db.js';

// Única fuente de verdad del flujo de estados (RF11, RF14, RF15).
// Transiciones permitidas: Abierto→En proceso→Resuelto→Cerrado y Abierto→Cancelado.
export const ACTIONS = {
  start: { from: 'Abierto', to: 'En proceso', who: 'agent' },
  resolve: { from: 'En proceso', to: 'Resuelto', who: 'agent' },
  confirm: { from: 'Resuelto', to: 'Cerrado', who: 'requester' },
  cancel: { from: 'Abierto', to: 'Cancelado', who: 'requester' },
};
export const FINAL = ['Cerrado', 'Cancelado'];

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Relación del usuario con el ticket
export const relation = (t, user) =>
  t.requester_id === user.id ? 'requester' : t.agent_id === user.id ? 'agent' : user.role === 'administrador' ? 'admin' : null;

// Acciones válidas para el usuario según rol, relación y estado actual
export function allowedActions(t, user, hasFeedback = false) {
  const rel = relation(t, user);
  const open = !FINAL.includes(t.status);
  const out = [];
  if (user.role === 'administrador' && open) out.push('assign');
  if (rel === 'agent' && user.role === 'agente') {
    if (t.status === 'Abierto') out.push('start');
    if (t.status === 'En proceso') out.push('resolve');
  }
  if (rel === 'requester' && user.role === 'solicitante') {
    if (t.status === 'Resuelto') out.push('confirm');
    if (t.status === 'Abierto') out.push('cancel');
    if (t.status === 'Cerrado' && !hasFeedback) out.push('feedback');
  }
  if (open && (rel === 'requester' || rel === 'agent')) out.push('message', 'attach');
  return out;
}

// Carga el ticket mínimo para validar permisos; 404 si no existe
export async function loadTicket(id, db = pool, lock = false) {
  if (!Number.isInteger(id)) throw new HttpError(404, 'Ticket no encontrado');
  const { rows } = await db.query(
    'SELECT id, status, requester_id, agent_id FROM tickets WHERE id = $1' + (lock ? ' FOR UPDATE' : ''), [id]);
  if (!rows[0]) throw new HttpError(404, 'Ticket no encontrado');
  return rows[0];
}

// Ejecuta una transición: valida, actualiza el ticket y guarda el historial en una sola transacción
export async function transition(ticketId, action, user, { solution } = {}) {
  const a = ACTIONS[action];
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const t = await loadTicket(ticketId, c, true);
    const mine = a.who === 'agent' ? t.agent_id === user.id : t.requester_id === user.id;
    if (!mine) throw new HttpError(403, a.who === 'agent' ? 'Solo el agente asignado puede realizar esta acción' : 'Solo el solicitante del ticket puede realizar esta acción');
    if (t.status !== a.from) throw new HttpError(409, `No se puede pasar de «${t.status}» a «${a.to}»`);
    let sol = null;
    if (action === 'resolve') {
      sol = typeof solution === 'string' ? solution.trim() : '';
      if (!sol) throw new HttpError(400, 'Escribe la solución para marcar el ticket como resuelto');
      if (sol.length > 4000) throw new HttpError(400, 'La solución no puede superar los 4000 caracteres');
    }
    await c.query(
      `UPDATE tickets SET status = $2::varchar, updated_at = now(),
         solution = COALESCE($3, solution),
         resolved_at = CASE WHEN $2::varchar = 'Resuelto' THEN now() ELSE resolved_at END,
         closed_at = CASE WHEN $2::varchar = 'Cerrado' THEN now() ELSE closed_at END
       WHERE id = $1`, [ticketId, a.to, sol]);
    await c.query('INSERT INTO ticket_history(ticket_id, from_status, to_status, changed_by) VALUES ($1,$2,$3,$4)',
      [ticketId, a.from, a.to, user.id]);
    await c.query('COMMIT');
    return a.to;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally { c.release(); }
}
