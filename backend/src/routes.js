import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret-cambiar';
const STATUS = ['Abierto', 'En Proceso', 'Resuelto', 'Cerrado'];
const PRIORITY = ['Baja', 'Media', 'Alta', 'Crítica'];
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function auth(req, res, next) {
  try { req.user = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET); next(); }
  catch { res.status(401).json({ error: 'Sesión inválida o expirada' }); }
}
const admin = (req, res, next) => req.user.role === 'admin' ? next() : res.status(403).json({ error: 'Solo para administradores' });

const TICKETS = `SELECT t.id, 'T-' || lpad(t.id::text, 3, '0') AS code, t.description, t.priority, t.status,
  t.created_at AS "createdAt", u.username, d.name AS department, tp.title AS topic
  FROM tickets t JOIN users u ON u.id = t.user_id JOIN departments d ON d.id = t.department_id JOIN topics tp ON tp.id = t.topic_id`;

const r = Router();

// RF01: autenticación
r.post('/auth/login', wrap(async (req, res) => {
  const { username, password } = req.body || {};
  if (typeof username !== 'string' || typeof password !== 'string') return res.status(400).json({ error: 'Datos incompletos' });
  const { rows } = await pool.query('SELECT * FROM users WHERE username = $1', [username.trim().toLowerCase()]);
  const u = rows[0];
  if (!u || !(await bcrypt.compare(password, u.password_hash))) return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
  await pool.query("INSERT INTO interactions(user_id, type, detail) VALUES ($1,'login',$2)", [u.id, u.role]);
  const user = { id: u.id, username: u.username, role: u.role };
  res.json({ token: jwt.sign(user, SECRET, { expiresIn: '8h' }), user });
}));

// RF02 y RF03: menú de departamentos con sus respuestas preprogramadas
r.get('/catalog', auth, wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT d.id, d.name, d.icon,
    COALESCE(json_agg(json_build_object('id', t.id, 'title', t.title, 'answer', t.answer) ORDER BY t.id) FILTER (WHERE t.id IS NOT NULL), '[]') AS topics
    FROM departments d LEFT JOIN topics t ON t.department_id = d.id GROUP BY d.id ORDER BY d.id`);
  res.json(rows);
}));

// Trazabilidad: consulta resuelta por el bot
r.post('/interactions/resolved', auth, wrap(async (req, res) => {
  const topicId = Number(req.body?.topicId);
  if (!Number.isInteger(topicId)) return res.status(400).json({ error: 'topicId inválido' });
  await pool.query("INSERT INTO interactions(user_id, type, topic_id) VALUES ($1,'resuelto_bot',$2)", [req.user.id, topicId]);
  res.status(201).json({ ok: true });
}));

r.get('/interactions', auth, admin, wrap(async (req, res) => {
  const { rows } = await pool.query(`SELECT i.id, i.type, i.detail, i.created_at AS "createdAt", u.username, tp.title AS topic, d.name AS department
    FROM interactions i LEFT JOIN users u ON u.id = i.user_id LEFT JOIN topics tp ON tp.id = i.topic_id
    LEFT JOIN departments d ON d.id = tp.department_id ORDER BY i.created_at DESC LIMIT 200`);
  const count = t => rows.filter(x => x.type === t).length;
  res.json({ summary: { resueltas: count('resuelto_bot'), derivadas: count('derivado_ticket') }, items: rows });
}));

// RF04: ticket automático cuando el bot no resolvió
r.post('/tickets', auth, wrap(async (req, res) => {
  const topicId = Number(req.body?.topicId);
  const description = String(req.body?.description || '').trim().slice(0, 1000);
  const t = Number.isInteger(topicId) && (await pool.query('SELECT id, department_id FROM topics WHERE id = $1', [topicId])).rows[0];
  if (!t) return res.status(400).json({ error: 'Tema inválido' });
  const ins = await pool.query('INSERT INTO tickets(user_id, department_id, topic_id, description) VALUES ($1,$2,$3,$4) RETURNING id',
    [req.user.id, t.department_id, t.id, description]);
  await pool.query("INSERT INTO interactions(user_id, type, topic_id, ticket_id) VALUES ($1,'derivado_ticket',$2,$3)", [req.user.id, t.id, ins.rows[0].id]);
  res.status(201).json((await pool.query(TICKETS + ' WHERE t.id = $1', [ins.rows[0].id])).rows[0]);
}));

r.get('/tickets', auth, wrap(async (req, res) => {
  const mine = req.user.role !== 'admin';
  const { rows } = await pool.query(TICKETS + (mine ? ' WHERE t.user_id = $1' : '') + ' ORDER BY t.id DESC', mine ? [req.user.id] : []);
  res.json(rows);
}));

// RF05: el administrador actualiza estado y prioridad
r.patch('/tickets/:id', auth, admin, wrap(async (req, res) => {
  const { status, priority } = req.body || {};
  if ((status && !STATUS.includes(status)) || (priority && !PRIORITY.includes(priority))) return res.status(400).json({ error: 'Valor inválido' });
  const up = await pool.query('UPDATE tickets SET status = COALESCE($1, status), priority = COALESCE($2, priority), updated_at = now() WHERE id = $3 RETURNING id',
    [status || null, priority || null, Number(req.params.id)]);
  if (!up.rows[0]) return res.status(404).json({ error: 'Ticket no encontrado' });
  await pool.query("INSERT INTO interactions(user_id, type, ticket_id, detail) VALUES ($1,'ticket_actualizado',$2,$3)",
    [req.user.id, up.rows[0].id, [status && 'estado → ' + status, priority && 'prioridad → ' + priority].filter(Boolean).join(', ')]);
  res.json((await pool.query(TICKETS + ' WHERE t.id = $1', [up.rows[0].id])).rows[0]);
}));

export default r;
