import jwt from 'jsonwebtoken';

export const SECRET = process.env.JWT_SECRET || 'dev-secret-cambiar';

export function requireAuth(req, res, next) {
  try {
    const token = (req.headers.authorization || '').replace(/^Bearer /, '');
    req.user = jwt.verify(token, SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Sesión inválida o expirada' });
  }
}

export const requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'No tienes permiso para esta acción' });

export const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
