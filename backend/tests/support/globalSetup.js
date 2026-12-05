// Una sola vez antes de la suite: recrea el esquema desde db/init.sql y crea las cuentas de prueba con init().
// Sin TEST_DATABASE_URL no hace nada y las pruebas de integración se omiten.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

export default async function globalSetup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.warn('\n[pruebas] TEST_DATABASE_URL no está definida: las pruebas de integración se omiten (solo corren las unitarias).');
    return;
  }
  process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'soporte-uploads-'));
  process.env.DATABASE_URL = url;
  const { pool, init } = await import('../../src/db.js');
  try {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await pool.query(fs.readFileSync(path.join(root, 'db/init.sql'), 'utf8'));
    await init();
  } finally {
    await pool.end();
  }
}
