// Datos de demostración: crea tickets y consultas de ejemplo con la API real y luego retrocede las fechas
// con SQL para que Indicadores muestre tiempos creíbles. Solo para una base recién creada.
//
//   docker compose down -v && docker compose up -d --build
//   node scripts/seed-demo.mjs        (desde la raíz del repositorio, con Docker en marcha)
//
// No toca db/init.sql ni se ejecuta al arrancar. El ticket crítico de la demo (TI, «Sin acceso a la red»)
// queda fuera a propósito: se crea en vivo.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const BASE = process.env.API_URL || 'http://localhost:8080/api';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PASSWORD = 'Demo1234';

async function call(token, method, path, body) {
  const headers = token ? { Authorization: 'Bearer ' + token } : {};
  let payload = body;
  if (body && !(body instanceof FormData)) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  const res = await fetch(BASE + path, { method, headers, body: payload });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status} ${data.error || ''}`);
  return data;
}

// PNG de 1x1 píxel, para tener adjuntos reales y descargables
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

// Consultas resueltas por autogestión (usuario, tema). Deja ~50 % de autogestión en promedio y distinto por área.
const RESUELTAS = [
  ['maria', 'Reembolso de gastos'], ['maria', 'Rendición de caja chica'],
  ['ana', 'Certificado de antigüedad'], ['ana', 'Solicitud de vacaciones'],
  ['pedro', 'Uso de logo y manual de marca'], ['ana', 'Solicitud de material gráfico'],
  ['maria', 'Limpieza especial o reserva de sala'],
  ['pedro', 'Restablecer contraseña de correo'], ['pedro', 'Instalar impresora'], ['maria', 'Restablecer contraseña de correo'],
];

// agoH: horas desde que se creó. resolveH: horas hasta resolverse. closeH: horas desde resuelto hasta cerrado.
const TICKETS = [
  { by: 'maria', topic: 'Pago urgente a proveedor bloqueado', type: 'Incidencia', guidance: 'Sin orientación (tema crítico)', end: 'En proceso', agent: 'agente2', agoH: 30, attach: true,
    desc: 'El pago al proveedor de insumos de oficina quedó bloqueado en el sistema y vence hoy. Necesito que lo liberen para no perder el descuento por pronto pago.',
    msgs: [['agente2', 'Hola María, estoy revisando el bloqueo con Tesorería. ¿Me indicas el número de la factura?'], ['maria', 'Es la factura 4821 por $1.250.000.']] },
  { by: 'maria', topic: 'Reembolso de gastos', type: 'Solicitud de servicio', guidance: 'Guía (no resolvió)', end: 'Cerrado', agent: 'agente2', agoH: 144, resolveH: 5, closeH: 3,
    desc: 'Pagué con mi tarjeta el taxi a la reunión con un cliente y quiero que me reembolsen $18.500. Tengo la boleta.',
    msgs: [['agente2', 'Recibí tu solicitud. ¿Puedes adjuntar la boleta?'], ['maria', 'Listo, ya la envié por correo.']],
    solution: 'Se aprobó el reembolso por $18.500 y quedará en tu próxima liquidación.', fb: [5, 5, 'Muy rápido, gracias.'] },
  { by: 'maria', topic: 'Rendición de caja chica', prio: 'Baja', type: 'Solicitud de servicio', guidance: 'Texto (no resolvió)', end: 'Abierto', agoH: 26,
    desc: 'No me queda claro si puedo rendir un gasto sin la boleta original. Necesito que alguien me confirme el procedimiento.' },
  { by: 'ana', topic: 'Solicitud de vacaciones', prio: 'Baja', type: 'Solicitud de servicio', guidance: 'Guía (no resolvió)', end: 'Cerrado', agent: 'agente2', agoH: 120, resolveH: 26, closeH: 4,
    desc: 'Quiero tomar vacaciones del 22 al 30 de diciembre, pero el portal no me deja seleccionar esas fechas.',
    msgs: [['agente2', 'Revisé tu saldo y las fechas están disponibles. Las habilito desde mi lado.']],
    solution: 'Se habilitaron las fechas en el portal. Ya puedes ingresar la solicitud del 22 al 30 de diciembre.', fb: [4, 5, ''] },
  { by: 'ana', topic: 'Licencia médica', type: 'Incidencia', guidance: 'Sin orientación (tema crítico)', end: 'Resuelto', agent: 'agente2', agoH: 72, resolveH: 20,
    desc: 'Tuve un accidente en la oficina y necesito dejar registrada la licencia y avisar a mi jefatura hoy mismo.',
    msgs: [['agente2', 'Ana, ya registré el accidente. Te explico cómo presentar la licencia.']],
    solution: 'Se registró el accidente laboral y se notificó a tu jefatura. Presenta la licencia en Recursos Humanos dentro de 48 horas.' },
  { by: 'pedro', topic: 'Restablecer contraseña de correo', prio: 'Alta', type: 'Incidencia', guidance: 'Guía (no resolvió)', end: 'Cerrado', agent: 'agente1', agoH: 96, resolveH: 3, closeH: 1,
    desc: 'Seguí la guía, pero no me llega el enlace de recuperación a mi correo alternativo.',
    msgs: [['agente1', 'Verifiqué tu cuenta: el correo alternativo estaba mal escrito. Ya lo corregí.']],
    solution: 'Se corrigió el correo alternativo y se envió un nuevo enlace de recuperación.', fb: [4, 3, 'Resuelto, pero tardó en responder.'] },
  { by: 'pedro', topic: 'Instalar impresora', type: 'Solicitud de servicio', guidance: 'PDF (no resolvió)', end: 'En proceso', agent: 'agente1', agoH: 50, attach: true,
    desc: 'La impresora del segundo piso no aparece en mi equipo, aunque seguí la guía en PDF.',
    msgs: [['agente1', 'Voy a conectarme a tu equipo para agregar el controlador.'], ['pedro', 'Perfecto, estaré disponible toda la tarde.']] },
  { by: 'pedro', topic: 'Falla en oficina', type: 'Incidencia', guidance: 'Texto (no resolvió)', end: 'Cerrado', agent: 'agente1', agoH: 120, resolveH: 30, closeH: 12,
    desc: 'El aire acondicionado de la sala de reuniones B no enfría y hace mucho ruido.',
    msgs: [['agente1', 'Coordiné la visita del técnico para mañana temprano.']],
    solution: 'El técnico limpió los filtros y cambió el condensador. El equipo ya enfría con normalidad.', fb: [3, 4, 'Funciona bien ahora.'] },
  { by: 'ana', topic: 'Fuga de agua o falla eléctrica', type: 'Incidencia', guidance: 'Sin orientación (tema crítico)', end: 'Abierto', agoH: 5,
    desc: 'Hay agua cayendo desde el cielo falso del pasillo del primer piso, cerca de los enchufes.' },
  { by: 'maria', topic: 'Solicitud de material gráfico', prio: 'Baja', type: 'Solicitud de servicio', guidance: 'Guía (no resolvió)', end: 'Resuelto', agent: 'agente2', agoH: 48, resolveH: 8,
    desc: 'Necesito un afiche para la campaña de fin de año con el nuevo logo.',
    msgs: [['agente2', 'Ya tengo el brief. Te comparto una primera propuesta mañana.']],
    solution: 'Se entregó el afiche en PDF e imagen. Revisa la versión final y confirma si estás conforme.' },
  { by: 'pedro', topic: 'Uso de logo y manual de marca', prio: 'Baja', type: 'Solicitud de servicio', guidance: 'PDF (no resolvió)', end: 'Cancelado', agoH: 70,
    desc: 'Necesito una versión del logo en fondo oscuro que no aparece en el manual de marca.' },
  { by: 'ana', topic: null, dept: 'Marketing', prio: 'Alta', type: 'Solicitud de servicio', guidance: 'Mi problema no aparece', end: 'Abierto', agent: 'agente2', agoH: 12,
    desc: 'Quiero pedir fotos del equipo para la sección «Quiénes somos» del sitio web, pero no encuentro el tema.' },
];

const U = {};
for (const n of ['admin', 'agente1', 'agente2', 'maria', 'pedro', 'ana']) {
  const r = await call(null, 'POST', '/auth/login', { email: n + '@demo.cl', password: PASSWORD });
  U[n] = { token: r.token, id: r.user.id };
}

// Solo sobre una base limpia
const existing = await call(U.admin.token, 'GET', '/tickets');
const before = await call(U.admin.token, 'GET', '/metrics');
if (existing.length || before.total.finished > 0) {
  console.error('La base ya tiene datos. Reinicia con: docker compose down -v && docker compose up -d --build');
  process.exit(1);
}

const catalog = await call(U.maria.token, 'GET', '/catalog');
const dept = {}, topics = {};
for (const d of catalog) {
  dept[d.name] = d.id;
  for (const c of d.categories) for (const t of c.topics) topics[t.title] = { id: t.id, dept: d.id, critical: t.isCritical };
}

console.log('Consultas resueltas por autogestión…');
for (const [who, title] of RESUELTAS) await call(U[who].token, 'POST', '/interactions/resolved', { topicId: topics[title].id });

console.log('Tickets…');
for (const t of TICKETS) {
  const tp = t.topic ? topics[t.topic] : null;
  const created = await call(U[t.by].token, 'POST', '/tickets', {
    topicId: tp ? tp.id : null, departmentId: tp ? tp.dept : dept[t.dept], guidanceReceived: t.guidance,
    description: t.desc, requestType: t.type, priority: tp?.critical ? 'Crítica' : (t.prio || 'Media'),
  });
  t.id = created.id;
  const act = (who, action, body) => call(U[who].token, 'POST', `/tickets/${t.id}/${action}`, body);

  if (t.agent) await call(U.admin.token, 'PATCH', `/tickets/${t.id}/assign`, { agentId: U[t.agent].id });
  if (['En proceso', 'Resuelto', 'Cerrado'].includes(t.end)) await act(t.agent, 'start');
  for (const [who, body] of t.msgs || []) await act(who, 'messages', { body });
  if (t.attach) {
    const fd = new FormData();
    fd.append('file', new Blob([PNG], { type: 'image/png' }), 'captura-pantalla.png');
    await call(U[t.by].token, 'POST', `/tickets/${t.id}/attachments`, fd);
  }
  if (['Resuelto', 'Cerrado'].includes(t.end)) await act(t.agent, 'resolve', { solution: t.solution });
  if (t.end === 'Cerrado') {
    await act(t.by, 'confirm');
    await call(U[t.by].token, 'POST', `/tickets/${t.id}/feedback`, { botScore: t.fb[0], agentScore: t.fb[1], comment: t.fb[2] || undefined });
  }
  if (t.end === 'Cancelado') await act(t.by, 'cancel');
  console.log(`  ${created.code}  ${t.end.padEnd(10)} ${t.topic || 'Mi problema no aparece'}`);
}

// Fechas: todo se creó en segundos; se retrocede para que haya días y horas reales entre los eventos.
const hrs = h => `now() - interval '${h} hours'`;
const sql = ['BEGIN;'];
for (const t of TICKETS) {
  const resolved = t.resolveH != null ? t.agoH - t.resolveH : null;
  const closed = t.closeH != null ? resolved - t.closeH : null;
  sql.push(`UPDATE tickets SET created_at = ${hrs(t.agoH)}, resolved_at = ${resolved == null ? 'NULL' : hrs(resolved)}, closed_at = ${closed == null ? 'NULL' : hrs(closed)} WHERE id = ${t.id};`);
}
sql.push(
  `UPDATE ticket_history h SET created_at = t.created_at + CASE
     WHEN h.from_status IS NULL THEN interval '0'
     WHEN h.note IS NOT NULL THEN interval '30 minutes'
     WHEN h.to_status = 'En proceso' THEN interval '1 hour'
     WHEN h.to_status = 'Resuelto' THEN t.resolved_at - t.created_at
     WHEN h.to_status = 'Cerrado' THEN t.closed_at - t.created_at
     ELSE interval '2 hours' END
   FROM tickets t WHERE t.id = h.ticket_id;`,
  `UPDATE ticket_messages m SET created_at = t.created_at + interval '90 minutes' + (s.rn - 1) * interval '25 minutes'
   FROM tickets t, (SELECT id, row_number() OVER (PARTITION BY ticket_id ORDER BY id) AS rn FROM ticket_messages) s
   WHERE s.id = m.id AND t.id = m.ticket_id;`,
  `UPDATE ticket_attachments a SET created_at = t.created_at + interval '2 hours' FROM tickets t WHERE t.id = a.ticket_id;`,
  `UPDATE feedback f SET created_at = t.closed_at + interval '10 minutes' FROM tickets t WHERE t.id = f.ticket_id;`,
  `UPDATE interactions i SET created_at = t.created_at FROM tickets t WHERE t.id = i.ticket_id;`,
  `UPDATE interactions SET created_at = now() - (id % 6) * interval '1 day' - (id % 5) * interval '1 hour' WHERE ticket_id IS NULL;`,
  // RF01: cuenta desactivada para mostrar que no puede iniciar sesión (no hay pantalla de usuarios en el MVP)
  `INSERT INTO users(name, email, password_hash, role, department_id, is_active)
   SELECT 'Luis Vera', 'luis@demo.cl', password_hash, 'solicitante', (SELECT id FROM departments WHERE name = 'Marketing'), false
   FROM users WHERE email = 'maria@demo.cl' ON CONFLICT (email) DO NOTHING;`,
  `UPDATE tickets t SET updated_at = GREATEST(t.created_at, t.resolved_at, t.closed_at,
     (SELECT max(created_at) FROM ticket_history WHERE ticket_id = t.id),
     (SELECT max(created_at) FROM ticket_messages WHERE ticket_id = t.id));`,
  'COMMIT;');

console.log('Ajustando fechas en la base de datos (solo datos de demo)…');
const r = spawnSync('docker', ['compose', 'exec', '-T', 'db', 'psql', '-U', 'soporte', '-d', 'soporte', '-v', 'ON_ERROR_STOP=1', '-q'],
  { cwd: ROOT, input: sql.join('\n'), encoding: 'utf8' });
if (r.status !== 0) { console.error('No se pudieron ajustar las fechas:', r.stderr || r.error); process.exit(1); }

const m = (await call(U.admin.token, 'GET', '/metrics')).total;
console.log(`\nListo. ${TICKETS.length} tickets y ${RESUELTAS.length} consultas resueltas.`);
console.log(`Autogestión ${m.selfServicePct} % · tiempo promedio de resolución ${m.avgResolutionHours} h · valoración asistente ${m.avgBotScore} / agente ${m.avgAgentScore}`);
console.log('Tickets por estado:', Object.entries(m.tickets).map(([k, v]) => `${k} ${v}`).join(', '));
console.log('Cuenta desactivada para la demo: luis@demo.cl (Demo1234). Límites: node scripts/demo-limites.mjs');
