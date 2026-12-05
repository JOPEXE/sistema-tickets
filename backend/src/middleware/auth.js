import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

// Sin JWT_SECRET se usa una clave aleatoria por arranque: nadie puede adivinarla, pero al reiniciar el backend se cierran las sesiones.
export const SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.JWT_SECRET) console.warn('JWT_SECRET no definido: se usa una clave aleatoria (las sesiones se cierran al reiniciar). Define JWT_SECRET en .env.');

export function requireAuth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    req.user = jwt.verify(token, SECRET, { algorithms: ['HS256'] });
    next();
  } catch {
    res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'No tienes permiso para esta acción' });

export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
