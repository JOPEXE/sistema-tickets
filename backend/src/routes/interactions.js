import { Router } from 'express';
import { pool } from '../db.js';
import { requireRole, wrap } from '../middleware/auth.js';

const r = Router();

// Consulta resuelta por autogestión (RF05).
r.post('/resolved', requireRole('solicitante'), wrap(async (req, res) => {
  const topicId = Number(req.body?.topicId);
  if (!Number.isInteger(topicId)) return res.status(400).json({ error: 'Tema inválido' });
  const t = await pool.query('SELECT 1 FROM topics WHERE id = $1', [topicId]);
  if (!t.rows[0]) return res.status(400).json({ error: 'Tema inválido' });
  await pool.query("INSERT INTO interactions(user_id, topic_id, result) VALUES ($1,$2,'resuelta')", [req.user.id, topicId]);
  res.status(201).json({ ok: true });
}));

export default r;
