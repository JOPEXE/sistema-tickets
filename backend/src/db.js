import pg from 'pg';
import bcrypt from 'bcryptjs';

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL || 'postgres://soporte:soporte123@localhost:5432/soporte',
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

// Espera a PostgreSQL y crea los usuarios de prueba (contraseñas con bcrypt) si no existen.
export async function init() {
  for (let i = 0; i < 20; i++) {
    try { await pool.query('SELECT 1'); break; }
    catch { if (i === 19) throw new Error('No se pudo conectar a PostgreSQL'); await new Promise(r => setTimeout(r, 1500)); }
  }
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
  if (rows[0].n === 0) {
    for (const [u, p, r] of [['usuario', '1234', 'usuario'], ['admin', 'admin', 'admin']]) {
      await pool.query('INSERT INTO users(username, password_hash, role) VALUES ($1,$2,$3)', [u, await bcrypt.hash(p, 10), r]);
    }
    console.log('Usuarios de prueba creados: usuario/1234 y admin/admin');
  }
}
