import pg from 'pg';
import bcrypt from 'bcryptjs';

if (!process.env.DATABASE_URL) throw new Error('Falta DATABASE_URL (ver README)');

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
});

const DEMO_PASSWORD = 'Demo1234';
const DEMO_USERS = [
  ['Administrador del Sistema', 'admin@demo.cl', 'administrador', 'TI'],
  ['Carlos Muñoz', 'agente1@demo.cl', 'agente', 'TI'],
  ['Camila Fuentes', 'agente2@demo.cl', 'agente', 'Finanzas'],
  ['María Soto', 'maria@demo.cl', 'solicitante', 'Finanzas'],
  ['Pedro Rojas', 'pedro@demo.cl', 'solicitante', 'TI'],
  ['Ana Pérez', 'ana@demo.cl', 'solicitante', 'Recursos Humanos'],
];

// Espera a PostgreSQL y crea las cuentas de prueba (bcrypt) si la tabla users está vacía.
export async function init() {
  for (let i = 0; i < 20; i++) {
    try { await pool.query('SELECT 1'); break; }
    catch { if (i === 19) throw new Error('No se pudo conectar a PostgreSQL'); await new Promise(r => setTimeout(r, 1500)); }
  }
  const { rows } = await pool.query('SELECT count(*)::int AS n FROM users');
  if (rows[0].n === 0) {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
    for (const [name, email, role, dept] of DEMO_USERS) {
      await pool.query(
        'INSERT INTO users(name, email, password_hash, role, department_id) VALUES ($1,$2,$3,$4,(SELECT id FROM departments WHERE name = $5))',
        [name, email, hash, role, dept]);
    }
    console.log('Cuentas de prueba creadas (contraseña Demo1234)');
  }
}
