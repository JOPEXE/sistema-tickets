import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from '../db.js';
import { SECRET, requireAuth, wrap } from '../middleware/auth.js';

const USER_SQL = `SELECT u.id, u.name, u.email, u.role, u.is_active, u.password_hash,
  u.department_id AS "departmentId", d.name AS "departmentName"
  FROM users u LEFT JOIN departments d ON d.id = u.department_id`;
const publicUser = ({ id, name, email, role, departmentId, departmentName }) => ({ id, name, email, role, departmentId, departmentName });

const r = Router();

// RF01: inicio de sesión con correo y contraseña
r.post('/login', wrap(async (req, res) => {
  const { email, password } = req.body || {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password)
    return res.status(400).json({ error: 'Ingresa tu correo y contraseña' });
  const { rows } = await pool.query(USER_SQL + ' WHERE u.email = $1', [email.trim().toLowerCase()]);
  const u = rows[0];
  const ok = u && u.is_active && await bcrypt.compare(password, u.password_hash);
  if (!ok) return res.status(401).json({ error: 'Correo o contraseña incorrectos' });
  const user = publicUser(u);
  res.json({ token: jwt.sign({ id: u.id, role: u.role }, SECRET, { expiresIn: '8h' }), user });
}));

// Usuario de la sesión actual
r.get('/me', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(USER_SQL + ' WHERE u.id = $1', [req.user.id]);
  if (!rows[0] || !rows[0].is_active) return res.status(401).json({ error: 'Sesión inválida o expirada' });
  res.json(publicUser(rows[0]));
}));

export default r;
