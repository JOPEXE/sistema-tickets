import { Router } from 'express';
import { pool } from '../db.js';
import { requireRole, wrap } from '../middleware/auth.js';
import { FINAL, HttpError, allowedActions, loadTicket, transition } from '../services/ticketState.js';

const r = Router();
const TYPES = ['Incidencia', 'Solicitud de servicio'];
const PRIORITIES = ['Baja', 'Media', 'Alta', 'Crítica'];
// Orden de atención: Crítica primero, luego Alta, Media y Baja
const PRIORITY_RANK = "CASE t.priority WHEN 'Crítica' THEN 4 WHEN 'Alta' THEN 3 WHEN 'Media' THEN 2 ELSE 1 END";
const bad = (res, msg) => res.status(400).json({ error: msg });

const LIST_SQL = `SELECT t.id, t.code, t.status, t.priority, t.created_at AS "createdAt",
  COALESCE(tp.title, 'Mi problema no aparece') AS topic, d.name AS department, COALESCE(a.name, 'Sin asignar') AS agent
  FROM tickets t JOIN departments d ON d.id = t.department_id LEFT JOIN topics tp ON tp.id = t.topic_id
  LEFT JOIN users a ON a.id = t.agent_id`;

// RF08: tickets propios abiertos del mismo tema
r.get('/duplicates', requireRole('solicitante'), wrap(async (req, res) => {
  const topicId = Number(req.query.topicId);
  if (!Number.isInteger(topicId)) return res.json([]);
  const { rows } = await pool.query(
    "SELECT id, code, status FROM tickets WHERE requester_id = $1 AND topic_id = $2 AND status IN ('Abierto','En proceso') ORDER BY id DESC",
    [req.user.id, topicId]);
  res.json(rows);
}));

// RF09: mis tickets
r.get('/mine', requireRole('solicitante'), wrap(async (req, res) => {
  const { rows } = await pool.query(LIST_SQL + ' WHERE t.requester_id = $1 ORDER BY t.created_at DESC, t.id DESC', [req.user.id]);
  res.json(rows);
}));

// RF07: creación transaccional (ticket + historial + interacción derivada)
r.post('/', requireRole('solicitante'), wrap(async (req, res) => {
  const b = req.body || {};
  const description = typeof b.description === 'string' ? b.description.trim() : '';
  if (!description) return bad(res, 'Describe tu problema');
  if (description.length > 2000) return bad(res, 'La descripción no puede superar los 2000 caracteres');
  if (!TYPES.includes(b.requestType)) return bad(res, 'Tipo de solicitud inválido');
  if (!PRIORITIES.includes(b.priority)) return bad(res, 'Prioridad inválida');
  const guidance = typeof b.guidanceReceived === 'string' ? b.guidanceReceived.trim().slice(0, 200) || null : null;
  const key = (req.get('Idempotency-Key') || '').trim().slice(0, 64) || null;

  // Reintento con la misma clave: devuelve el ticket ya creado
  if (key) {
    const { rows } = await pool.query(LIST_SQL + ' WHERE t.idempotency_key = $1 AND t.requester_id = $2', [key, req.user.id]);
    if (rows[0]) return res.status(200).json(rows[0]);
  }

  let departmentId = Number(b.departmentId);
  let topicId = null, priority = b.priority;
  if (b.topicId !== null && b.topicId !== undefined) {
    topicId = Number(b.topicId);
    const t = Number.isInteger(topicId) ? await pool.query('SELECT department_id, is_critical FROM topics WHERE id = $1', [topicId]) : { rows: [] };
    if (!t.rows[0]) return bad(res, 'Tema inválido');
    departmentId = t.rows[0].department_id;
    if (t.rows[0].is_critical) priority = 'Crítica';
  }
  if (!Number.isInteger(departmentId)) return bad(res, 'Área inválida');
  const dep = await pool.query('SELECT 1 FROM departments WHERE id = $1', [departmentId]);
  if (!dep.rows[0]) return bad(res, 'Área inválida');

  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const t = await c.query(
      `INSERT INTO tickets(requester_id, department_id, topic_id, guidance_received, description, request_type, priority, idempotency_key)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [req.user.id, departmentId, topicId, guidance, description, b.requestType, priority, key]);
    const id = t.rows[0].id;
    await c.query('INSERT INTO ticket_history(ticket_id, from_status, to_status, changed_by) VALUES ($1,NULL,$2,$3)', [id, 'Abierto', req.user.id]);
    await c.query("INSERT INTO interactions(user_id, topic_id, ticket_id, result) VALUES ($1,$2,$3,'derivada')", [req.user.id, topicId, id]);
    await c.query('COMMIT');
    // El código se entrega solo después del COMMIT
    const { rows } = await pool.query(LIST_SQL + ' WHERE t.id = $1', [id]);
    res.status(201).json(rows[0]);
  } catch (e) {
    await c.query('ROLLBACK');
    // Carrera con la misma clave de idempotencia: se devuelve el ticket ganador
    if (e.code === '23505' && key) {
      const { rows } = await pool.query(LIST_SQL + ' WHERE t.idempotency_key = $1 AND t.requester_id = $2', [key, req.user.id]);
      if (rows[0]) return res.status(200).json(rows[0]);
    }
    throw e;
  } finally { c.release(); }
}));

const STATUSES = ['Abierto', 'En proceso', 'Resuelto', 'Cerrado', 'Cancelado'];
const ORDER = `ORDER BY ${PRIORITY_RANK} DESC, t.created_at ASC, t.id ASC`;

// RF10: el administrador ve todos los tickets (por prioridad, críticos primero, y luego los más antiguos)
r.get('/', requireRole('administrador'), wrap(async (req, res) => {
  const where = [], args = [];
  if (req.query.status) {
    if (!STATUSES.includes(req.query.status)) return bad(res, 'Estado inválido');
    args.push(req.query.status); where.push(`t.status = $${args.length}`);
  }
  if (req.query.departmentId) {
    const d = Number(req.query.departmentId);
    if (!Number.isInteger(d)) return bad(res, 'Área inválida');
    args.push(d); where.push(`t.department_id = $${args.length}`);
  }
  if (req.query.unassigned === '1') where.push('t.agent_id IS NULL');
  const { rows } = await pool.query(
    `SELECT t.id, t.code, t.status, t.priority, t.request_type AS "requestType", t.description,
       t.created_at AS "createdAt", t.updated_at AS "updatedAt", t.department_id AS "departmentId",
       COALESCE(tp.title, 'Mi problema no aparece') AS topic, d.name AS department,
       t.agent_id AS "agentId", a.name AS agent, u.name AS requester
     FROM tickets t JOIN departments d ON d.id = t.department_id JOIN users u ON u.id = t.requester_id
     LEFT JOIN topics tp ON tp.id = t.topic_id LEFT JOIN users a ON a.id = t.agent_id
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ${ORDER}`, args);
  res.json(rows);
}));

// RF11: el agente ve solo los tickets que tiene asignados, críticos primero
r.get('/assigned', requireRole('agente'), wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT t.id, t.code, t.status, t.priority, t.created_at AS "createdAt", t.updated_at AS "updatedAt",
       t.resolved_at AS "resolvedAt", COALESCE(tp.title, 'Mi problema no aparece') AS topic, d.name AS department,
       f.agent_score AS "agentScore"
     FROM tickets t JOIN departments d ON d.id = t.department_id LEFT JOIN topics tp ON tp.id = t.topic_id
     LEFT JOIN feedback f ON f.ticket_id = t.id
     WHERE t.agent_id = $1 ORDER BY ${PRIORITY_RANK} DESC, t.updated_at DESC, t.id DESC`, [req.user.id]);
  res.json(rows);
}));

// RF10: asignación manual de agente (el estado no cambia; queda nota en el historial)
r.patch('/:id/assign', requireRole('administrador'), wrap(async (req, res) => {
  const agentId = Number(req.body?.agentId);
  if (!Number.isInteger(agentId)) return bad(res, 'Elige un agente');
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const t = await loadTicket(Number(req.params.id), c, true);
    if (FINAL.includes(t.status)) throw new HttpError(409, `No se puede asignar un ticket ${t.status.toLowerCase()}`);
    const a = await c.query("SELECT name FROM users WHERE id = $1 AND role = 'agente' AND is_active", [agentId]);
    if (!a.rows[0]) throw new HttpError(400, 'El agente no existe o está inactivo');
    await c.query('UPDATE tickets SET agent_id = $2, updated_at = now() WHERE id = $1', [t.id, agentId]);
    await c.query('INSERT INTO ticket_history(ticket_id, from_status, to_status, changed_by, note) VALUES ($1,$2,$2,$3,$4)',
      [t.id, t.status, req.user.id, 'Asignado a ' + a.rows[0].name]);
    await c.query('COMMIT');
    res.json({ ok: true, agent: a.rows[0].name });
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}));

// RF11 y RF14: transiciones del flujo fijo (permisos y estado se validan en ticketState)
const act = (action, role) => [requireRole(role), wrap(async (req, res) => {
  const status = await transition(Number(req.params.id), action, req.user, req.body);
  res.json({ ok: true, status });
})];
r.post('/:id/start', ...act('start', 'agente'));
r.post('/:id/resolve', ...act('resolve', 'agente'));
r.post('/:id/confirm', ...act('confirm', 'solicitante'));
r.post('/:id/cancel', ...act('cancel', 'solicitante'));

// Detalle: solicitante dueño, agente asignado o administrador
r.get('/:id', wrap(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(404).json({ error: 'Ticket no encontrado' });
  const { rows } = await pool.query(
    `SELECT t.id, t.code, t.status, t.priority, t.request_type AS "requestType", t.description,
       t.guidance_received AS "guidanceReceived", t.solution, t.requester_id, t.agent_id,
       t.created_at AS "createdAt", t.updated_at AS "updatedAt", t.resolved_at AS "resolvedAt", t.closed_at AS "closedAt",
       COALESCE(tp.title, 'Mi problema no aparece') AS topic, d.name AS department,
       u.name AS requester, COALESCE(a.name, 'Sin asignar') AS agent
     FROM tickets t JOIN departments d ON d.id = t.department_id JOIN users u ON u.id = t.requester_id
     LEFT JOIN topics tp ON tp.id = t.topic_id LEFT JOIN users a ON a.id = t.agent_id WHERE t.id = $1`, [id]);
  const t = rows[0];
  if (!t) return res.status(404).json({ error: 'Ticket no encontrado' });
  const { id: uid, role } = req.user;
  if (!(role === 'administrador' || t.requester_id === uid || t.agent_id === uid))
    return res.status(403).json({ error: 'No tienes permiso para ver este ticket' });
  const h = await pool.query(
    `SELECT h.id, h.from_status AS "fromStatus", h.to_status AS "toStatus", h.note, h.created_at AS "createdAt", u.name AS "changedBy"
     FROM ticket_history h JOIN users u ON u.id = h.changed_by WHERE h.ticket_id = $1 ORDER BY h.created_at, h.id`, [id]);
  const m = await pool.query(
    `SELECT m.id, m.body, m.created_at AS "createdAt", u.name AS author, u.role AS "authorRole"
     FROM ticket_messages m JOIN users u ON u.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.created_at, m.id`, [id]);
  const at = await pool.query(
    `SELECT a.id, a.original_name AS name, a.mime_type AS "mimeType", a.size_bytes AS size, a.created_at AS "createdAt", u.name AS "uploadedBy",
       a.uploaded_by AS "uploadedById"
     FROM ticket_attachments a JOIN users u ON u.id = a.uploaded_by WHERE a.ticket_id = $1 ORDER BY a.id`, [id]);
  const f = await pool.query('SELECT bot_score AS "botScore", agent_score AS "agentScore", comment, created_at AS "createdAt" FROM feedback WHERE ticket_id = $1', [id]);
  const actions = allowedActions(t, { id: uid, role }, !!f.rows[0]);
  delete t.requester_id; delete t.agent_id;
  res.json({ ...t, history: h.rows, messages: m.rows, attachments: at.rows, feedback: f.rows[0] || null, allowedActions: actions });
}));

export default r;
