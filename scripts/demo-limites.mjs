// Demostración de límites: intenta, con la API real, todo lo que el sistema NO debe permitir y muestra
// que el backend lo rechaza. Al final compara los tickets y los indicadores de antes y después: no cambia nada,
// así que se puede correr antes o durante la demo sin afectar el guion.
//
//   node scripts/demo-limites.mjs              (después de node scripts/seed-demo.mjs)
//   node scripts/demo-limites.mjs --archivos   (además deja en demo-archivos/ los archivos para probar en la interfaz)
//
// Usa solo 2 intentos de login fallidos; el límite es 8 y un login correcto lo reinicia.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.API_URL || 'http://localhost:8080/api';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PASSWORD = 'Demo1234';

// Archivos de prueba
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FILES = {
  'captura.png': { data: PNG, type: 'image/png', note: 'válido' },
  'notas.txt': { data: Buffer.from('Notas de la reunión\n'), type: 'text/plain', note: 'formato no permitido' },
  'falso.png': { data: Buffer.from('Esto es texto con extensión .png\n'), type: 'image/png', note: 'dice ser png, pero no lo es' },
  // 5,5 MB: pasa el límite de nginx (6 MB) y lo rechaza el backend con su mensaje
  'grande.pdf': { data: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5.5 * 1024 * 1024, 0x20)]), type: 'application/pdf', note: 'supera 5 MB' },
};

if (process.argv.includes('--archivos')) {
  const dir = path.join(ROOT, 'demo-archivos');
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, f] of Object.entries(FILES)) fs.writeFileSync(path.join(dir, name), f.data);
  console.log(`Archivos de prueba en ${dir}: ${Object.entries(FILES).map(([n, f]) => `${n} (${f.note})`).join(', ')}\n`);
}

async function call(token, method, p, body) {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  let payload = body;
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + p, { method, headers, body: payload });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const ok = async (...a) => {
  const r = await call(...a);
  if (r.status >= 300) throw new Error(`${a[1]} ${a[2]} -> ${r.status} ${r.data.error || ''}`);
  return r.data;
};
const file = name => {
  const fd = new FormData();
  fd.append('file', new Blob([FILES[name].data], { type: FILES[name].type }), name);
  return fd;
};

// Logins fallidos primero: el login correcto que viene después reinicia el contador del limitador
const fails = [
  await call(null, 'POST', '/auth/login', { email: 'maria@demo.cl', password: 'clave-incorrecta' }),
  await call(null, 'POST', '/auth/login', { email: 'luis@demo.cl', password: PASSWORD }),
];
const U = {};
for (const n of ['admin', 'agente1', 'agente2', 'maria', 'pedro', 'ana']) {
  const r = await ok(null, 'POST', '/auth/login', { email: n + '@demo.cl', password: PASSWORD });
  U[n] = { token: r.token, id: r.user.id };
}
const T = n => U[n].token;

// Tickets de scripts/seed-demo.mjs, por código
const list = await ok(T('admin'), 'GET', '/tickets');
const K = Object.fromEntries(list.map(t => [t.code, t.id]));
const need = ['TCK-0001', 'TCK-0002', 'TCK-0005', 'TCK-0006', 'TCK-0007', 'TCK-0011'];
if (need.some(c => !K[c])) {
  console.error('Faltan los datos de demostración. Corre primero: node scripts/seed-demo.mjs');
  process.exit(1);
}
const snapshot = async () => JSON.stringify([
  (await ok(T('admin'), 'GET', '/tickets')).map(t => [t.code, t.status, t.agentId, t.updatedAt]),
  await ok(T('admin'), 'GET', '/metrics'),
]);
const before = await snapshot();

const t1 = await ok(T('maria'), 'GET', `/tickets/${K['TCK-0001']}`);
const att1 = t1.attachments[0]?.id;
const catalog = await ok(T('maria'), 'GET', '/catalog');
const topic = catalog.flatMap(d => d.categories.flatMap(c => c.topics)).find(t => t.title === 'Reembolso de gastos');
const newTicket = { topicId: topic.id, guidanceReceived: 'Guía (no resolvió)', description: 'Prueba', requestType: 'Incidencia', priority: 'Media' };

// [RF, qué se intenta, código esperado, petición]
const CASES = [
  ['Inicio de sesión (RF01)'],
  ['RF01', 'Entrar con contraseña incorrecta', 401, async () => fails[0]],
  ['RF01', 'Entrar con una cuenta desactivada (luis@demo.cl)', 401, async () => fails[1]],
  ['RF01', 'Usar la API sin iniciar sesión', 401, () => call(null, 'GET', '/tickets/mine')],
  ['RF01', 'Usar un token falsificado', 401, () => call('eyJhbGciOiJIUzI1NiJ9.eyJpZCI6MSwicm9sZSI6ImFkbWluaXN0cmFkb3IifQ.firma-falsa', 'GET', '/tickets')],

  ['Permisos por rol, verificados en el backend (RF02)'],
  ['RF02', 'Solicitante pide la lista de todos los tickets', 403, () => call(T('maria'), 'GET', '/tickets')],
  ['RF02', 'Solicitante abre Indicadores', 403, () => call(T('maria'), 'GET', '/metrics')],
  ['RF02', 'Solicitante se asigna un agente', 403, () => call(T('maria'), 'PATCH', `/tickets/${K['TCK-0001']}/assign`, { agentId: U.agente1.id })],
  ['RF02', 'Agente crea un ticket', 403, () => call(T('agente1'), 'POST', '/tickets', newTicket)],
  ['RF02', 'Administrador atiende un ticket (Comenzar atención)', 403, () => call(T('admin'), 'POST', `/tickets/${K['TCK-0007']}/start`)],
  ['RF02', 'Administrador escribe un mensaje (solo lectura)', 403, () => call(T('admin'), 'POST', `/tickets/${K['TCK-0001']}/messages`, { body: 'Hola' })],

  ['Cada uno ve solo lo suyo (RF09, RF11, RF13)'],
  ['RF09', 'Pedro abre un ticket de María (TCK-0001)', 403, () => call(T('pedro'), 'GET', `/tickets/${K['TCK-0001']}`)],
  ['RF11', 'Agente de TI abre un ticket asignado a Finanzas (TCK-0001)', 403, () => call(T('agente1'), 'GET', `/tickets/${K['TCK-0001']}`)],
  ['RF11', 'Agente de TI atiende un ticket ajeno (TCK-0001)', 403, () => call(T('agente1'), 'POST', `/tickets/${K['TCK-0001']}/resolve`, { solution: 'x' })],
  ['RF13', 'Pedro descarga un adjunto del ticket de María', 403, () => call(T('pedro'), 'GET', `/attachments/${att1}/download`)],

  ['Flujo fijo de estados (RF11, RF14)'],
  ['RF14', 'María confirma un ticket que está En proceso (TCK-0001)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/confirm`)],
  ['RF14', 'María cancela un ticket que ya está En proceso (TCK-0001)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/cancel`)],
  ['RF14', 'Pedro cancela un ticket Cerrado (TCK-0006)', 409, () => call(T('pedro'), 'POST', `/tickets/${K['TCK-0006']}/cancel`)],
  ['RF11', 'Agente vuelve a iniciar un ticket Resuelto (TCK-0005)', 409, () => call(T('agente2'), 'POST', `/tickets/${K['TCK-0005']}/start`)],
  ['RF11', 'Agente marca Resuelto sin escribir la solución (TCK-0007)', 400, () => call(T('agente1'), 'POST', `/tickets/${K['TCK-0007']}/resolve`, { solution: '   ' })],
  ['RF10', 'Administrador asigna un ticket Cancelado (TCK-0011)', 409, () => call(T('admin'), 'PATCH', `/tickets/${K['TCK-0011']}/assign`, { agentId: U.agente1.id })],
  ['RF10', 'Administrador asigna a alguien que no es agente', 400, () => call(T('admin'), 'PATCH', `/tickets/${K['TCK-0001']}/assign`, { agentId: U.maria.id })],

  ['Creación del ticket (RF07)'],
  ['RF07', 'Crear un ticket sin descripción', 400, () => call(T('maria'), 'POST', '/tickets', { ...newTicket, description: '  ' })],
  ['RF07', 'Descripción de más de 2000 caracteres', 400, () => call(T('maria'), 'POST', '/tickets', { ...newTicket, description: 'a'.repeat(2001) })],
  ['RF07', 'Prioridad fuera de las 4 permitidas («Urgente»)', 400, () => call(T('maria'), 'POST', '/tickets', { ...newTicket, priority: 'Urgente' })],
  ['RF07', 'Tipo de solicitud inventado', 400, () => call(T('maria'), 'POST', '/tickets', { ...newTicket, requestType: 'Reclamo' })],

  ['Mensajes (RF12)'],
  ['RF12', 'Mensaje vacío', 400, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/messages`, { body: '  ' })],
  ['RF12', 'Mensaje en un ticket Cerrado (TCK-0002)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0002']}/messages`, { body: 'Hola' })],

  ['Adjuntos (RF13)'],
  ['RF13', 'Subir notas.txt', 400, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/attachments`, file('notas.txt'))],
  ['RF13', 'Subir falso.png (texto renombrado)', 400, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/attachments`, file('falso.png'))],
  ['RF13', 'Subir grande.pdf (5,5 MB)', 400, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/attachments`, file('grande.pdf'))],
  ['RF13', 'Subir un archivo a un ticket Cerrado (TCK-0002)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0002']}/attachments`, file('captura.png'))],
  ['RF13', 'El agente borra el adjunto que subió María', 403, () => call(T('agente2'), 'DELETE', `/tickets/${K['TCK-0001']}/attachments/${att1}`)],

  ['Valoración (RF16)'],
  ['RF16', 'Valorar un ticket que no está Cerrado (TCK-0001)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0001']}/feedback`, { botScore: 5, agentScore: 5 })],
  ['RF16', 'Valorar con 7 estrellas', 400, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0002']}/feedback`, { botScore: 7 })],
  ['RF16', 'Valorar dos veces el mismo ticket (TCK-0002)', 409, () => call(T('maria'), 'POST', `/tickets/${K['TCK-0002']}/feedback`, { botScore: 1, agentScore: 1 })],
  ['RF16', 'Pedro valora el ticket de María (TCK-0002)', 403, () => call(T('pedro'), 'POST', `/tickets/${K['TCK-0002']}/feedback`, { botScore: 1 })],
];

let passed = 0, total = 0;
for (const [rf, what, expected, run] of CASES) {
  if (!what) { console.log(`\n\x1b[1m${rf}\x1b[0m`); continue; }
  total++;
  const r = await run();
  const good = r.status === expected;
  if (good) passed++;
  const mark = good ? '\x1b[32m✔ rechazado\x1b[0m' : `\x1b[31m✘ esperaba ${expected}\x1b[0m`;
  console.log(`  ${mark}  ${what}\n      ${r.status} · ${r.data.error || ''}`);
}

const same = before === await snapshot();
console.log(`\n${passed} de ${total} intentos rechazados como corresponde.`);
console.log(same ? 'Tickets e indicadores quedaron exactamente igual: no se guardó nada.' : '\x1b[31mATENCIÓN: los tickets o indicadores cambiaron.\x1b[0m');
process.exit(passed === total && same ? 0 : 1);
