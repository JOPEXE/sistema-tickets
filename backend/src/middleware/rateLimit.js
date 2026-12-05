// Limitador en memoria, sin dependencias. Solo cuenta los intentos fallidos (un login correcto lo reinicia)
// y se vacía al reiniciar el backend.
export function failureLimiter({ max, windowMs }) {
  const hits = new Map(); // ip -> { n, reset }
  const active = ip => {
    const h = hits.get(ip);
    if (h && h.reset > Date.now()) return h;
    hits.delete(ip);
    return null;
  };
  return {
    // Corta con 429 si la IP ya agotó sus intentos fallidos
    guard(req, res, next) {
      const h = active(req.ip);
      if (h && h.n >= max) {
        res.set('Retry-After', String(Math.ceil((h.reset - Date.now()) / 1000)));
        return res.status(429).json({ error: 'Demasiados intentos. Intenta de nuevo en unos minutos' });
      }
      next();
    },
    fail(ip) {
      if (hits.size > 1000) for (const k of hits.keys()) active(k); // poda las IP vencidas
      const h = active(ip) || { n: 0, reset: Date.now() + windowMs };
      h.n++;
      hits.set(ip, h);
    },
    reset(ip) { hits.delete(ip); },
  };
}
