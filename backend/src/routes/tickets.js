import { Router } from 'express';
import { pool } from '../db.js';
import { requireRole, wrap } from '../middleware/auth.js';

const r = Router();

// TODO etapa 2: creación transaccional (ticket + historial + interacción), aviso de duplicado,
// mensajes, adjuntos, asignación, cambios de estado y valoración.
r.post('/', requireRole('solicitante'), wrap(async (req, res) => {
  const topicId = Number(req.body?.topicId);
  const description = String(req.body?.description || '').trim().slice(0, 1000);
  const { rows } = Number.isInteger(topicId)
    ? await pool.query('SELECT id, department_id, title FROM topics WHERE id = $1', [topicId]) : { rows: [] };
  if (!rows[0]) return res.status(400).json({ error: 'Tema inválido' });
  if (!description) return res.status(400).json({ error: 'Describe tu problema' });
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const t = await c.query(
      `INSERT INTO tickets(requester_id, department_id, topic_id, description, request_type)
       VALUES ($1,$2,$3,$4,'Incidencia') RETURNING id, code, status, priority`,
      [req.user.id, rows[0].department_id, rows[0].id, description]);
    await c.query('INSERT INTO ticket_history(ticket_id, from_status, to_status, changed_by) VALUES ($1,NULL,$2,$3)',
      [t.rows[0].id, 'Abierto', req.user.id]);
    await c.query("INSERT INTO interactions(user_id, topic_id, ticket_id, result) VALUES ($1,$2,$3,'derivada')",
      [req.user.id, rows[0].id, t.rows[0].id]);
    await c.query('COMMIT');
    res.status(201).json({ ...t.rows[0], topic: rows[0].title });
  } catch (e) { await c.query('ROLLBACK'); throw e; } finally { c.release(); }
}));

r.get('/', requireRole('solicitante', 'agente', 'administrador'), wrap(async (req, res) => {
  const { id, role } = req.user;
  const where = role === 'solicitante' ? 'WHERE t.requester_id = $1' : role === 'agente' ? 'WHERE t.agent_id = $1' : '';
  const { rows } = await pool.query(
    `SELECT t.id, t.code, t.status, t.priority, t.created_at AS "createdAt", tp.title AS topic, d.name AS department, a.name AS agent
     FROM tickets t JOIN departments d ON d.id = t.department_id LEFT JOIN topics tp ON tp.id = t.topic_id
     LEFT JOIN users a ON a.id = t.agent_id ${where} ORDER BY (t.priority = 'Crítica') DESC, t.id DESC`,
    where ? [id] : []);
  res.json(rows);
}));

export default r;
