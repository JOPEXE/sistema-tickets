import request from 'supertest';

export const hasDb = !!process.env.TEST_DATABASE_URL;
// Sin base de datos de pruebas, los bloques de integración se marcan como omitidos
export const describeDb = hasDb ? describe : describe.skip;

export const PASSWORD = 'Demo1234';
export const USERS = {
  admin: 'admin@demo.cl', agente1: 'agente1@demo.cl', agente2: 'agente2@demo.cl',
  maria: 'maria@demo.cl', pedro: 'pedro@demo.cl', ana: 'ana@demo.cl',
};

// La app y el pool se cargan de forma diferida para no tocar disco ni base si la suite se omite
export async function loadApp() {
  const app = (await import('../../src/app.js')).default;
  const { pool } = await import('../../src/db.js');
  return { app, pool, api: request(app) };
}

export async function login(api, who) {
  const res = await api.post('/api/auth/login').send({ email: USERS[who], password: PASSWORD });
  if (res.status !== 200) throw new Error(`Login de ${who} falló: ${res.status}`);
  return { token: res.body.token, user: res.body.user, auth: { Authorization: 'Bearer ' + res.body.token } };
}

export async function loginAll(api) {
  const out = {};
  for (const who of Object.keys(USERS)) out[who] = await login(api, who);
  return out;
}

export async function topicId(api, session, title) {
  const res = await api.get('/api/catalog').set(session.auth);
  for (const d of res.body) for (const c of d.categories) for (const t of c.topics) if (t.title === title) return t.id;
  throw new Error('Tema no encontrado: ' + title);
}

let seq = 0;
export async function createTicket(api, session, body = {}, key) {
  const req = api.post('/api/tickets').set(session.auth);
  if (key) req.set('Idempotency-Key', key);
  return req.send({
    topicId: null, departmentId: 1, description: 'Descripción de prueba ' + (++seq),
    requestType: 'Incidencia', priority: 'Normal', ...body,
  });
}

// Binarios mínimos con la firma (magic bytes) correcta de cada formato
export const PNG = Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(32, 1)]);
export const JPG = Buffer.concat([Buffer.from('ffd8ffe0', 'hex'), Buffer.alloc(32, 2)]);
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n');
