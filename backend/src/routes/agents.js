import { Router } from 'express';
import { pool } from '../db.js';
import { wrap } from '../middleware/auth.js';

const r = Router();

// RF10: agentes activos para asignar (el montaje exige rol administrador)
r.get('/', wrap(async (req, res) => {
  const { rows } = await pool.query(
    `SELECT u.id, u.name, d.name AS department FROM users u LEFT JOIN departments d ON d.id = u.department_id
     WHERE u.role = 'agente' AND u.is_active ORDER BY u.name`);
  res.json(rows);
}));

export default r;
