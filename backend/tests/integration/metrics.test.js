import { describeDb, loadApp, loginAll, topicId, createTicket } from './helpers.js';

// Escenario controlado: se vacían los datos transaccionales y se construye un conjunto conocido.
//   Finanzas: 3 consultas resueltas + 2 derivadas (ticket cerrado en 3 h con valoración 4/5, y ticket cancelado) → 60 %
//   TI:       1 derivada (ticket crítico abierto) → 0 %
describeDb('Integración: indicadores (RF17)', () => {
  let api, pool, s, res;

  beforeAll(async () => {
    ({ api, pool } = await loadApp());
    await pool.query('TRUNCATE feedback, ticket_attachments, ticket_messages, ticket_history, interactions, tickets RESTART IDENTITY CASCADE');
    s = await loginAll(api);
    const reembolso = await topicId(api, s.maria, 'Reembolso de gastos');
    const red = await topicId(api, s.pedro, 'Sin acceso a la red');

    for (let i = 0; i < 3; i++) await api.post('/api/interactions/resolved').set(s.maria.auth).send({ topicId: reembolso });

    const t1 = (await createTicket(api, s.maria, { topicId: reembolso })).body.id;
    await api.patch(`/api/tickets/${t1}/assign`).set(s.admin.auth).send({ agentId: s.agente2.user.id });
    await api.post(`/api/tickets/${t1}/start`).set(s.agente2.auth);
    await api.post(`/api/tickets/${t1}/resolve`).set(s.agente2.auth).send({ solution: 'Reembolsado' });
    await api.post(`/api/tickets/${t1}/confirm`).set(s.maria.auth);
    await api.post(`/api/tickets/${t1}/feedback`).set(s.maria.auth).send({ botScore: 4, agentScore: 5 });
    await pool.query("UPDATE tickets SET created_at = resolved_at - interval '3 hours' WHERE id = $1", [t1]);

    const t2 = (await createTicket(api, s.maria, { topicId: reembolso })).body.id;
    await api.post(`/api/tickets/${t2}/cancel`).set(s.maria.auth);

    await createTicket(api, s.pedro, { topicId: red });
    res = await api.get('/api/metrics').set(s.admin.auth);
  });
  afterAll(() => pool.end());

  const dept = name => res.body.departments.find(d => d.department === name);

  test('responde 200 con un registro por departamento y el total', () => {
    expect(res.status).toBe(200);
    expect(res.body.departments.map(d => d.department)).toEqual(['Finanzas', 'Recursos Humanos', 'Marketing', 'Mantenimiento', 'TI']);
    expect(res.body.total.department).toBe('Total');
  });

  test('Finanzas: % de autogestión = resueltas / (resueltas + derivadas)', () => {
    expect(dept('Finanzas')).toMatchObject({ resolved: 3, referred: 2, finished: 5, selfServicePct: 60 });
  });

  test('Finanzas: tickets por estado', () => {
    expect(dept('Finanzas').tickets).toEqual({ Abierto: 0, 'En proceso': 0, Resuelto: 0, Cerrado: 1, Cancelado: 1 });
  });

  test('Finanzas: tiempo promedio de resolución y valoración promedio', () => {
    expect(dept('Finanzas').avgResolutionHours).toBeCloseTo(3, 1);
    expect(dept('Finanzas').avgBotScore).toBe(4);
    expect(dept('Finanzas').avgAgentScore).toBe(5);
  });

  test('TI: 0 % de autogestión, un ticket abierto y sin promedios', () => {
    expect(dept('TI')).toMatchObject({ resolved: 0, referred: 1, selfServicePct: 0, avgResolutionHours: null, avgBotScore: null, avgAgentScore: null });
    expect(dept('TI').tickets).toEqual({ Abierto: 1, 'En proceso': 0, Resuelto: 0, Cerrado: 0, Cancelado: 0 });
  });

  test('un departamento sin actividad tiene ceros y promedios nulos', () => {
    expect(dept('Marketing')).toMatchObject({ finished: 0, selfServicePct: 0, avgResolutionHours: null, avgBotScore: null });
  });

  test('el total suma los departamentos y pondera los promedios', () => {
    expect(res.body.total).toMatchObject({ resolved: 3, referred: 3, finished: 6, selfServicePct: 50 });
    expect(res.body.total.tickets).toEqual({ Abierto: 1, 'En proceso': 0, Resuelto: 0, Cerrado: 1, Cancelado: 1 });
    expect(res.body.total.avgBotScore).toBe(4);
    expect(res.body.total.avgResolutionHours).toBeCloseTo(3, 1);
  });

  test('el % se redondea a un decimal (1 resuelta de 3 = 33.3)', async () => {
    const rh = await topicId(api, s.ana, 'Certificado de antigüedad');
    await api.post('/api/interactions/resolved').set(s.ana.auth).send({ topicId: rh });
    await createTicket(api, s.ana, { topicId: rh });
    await createTicket(api, s.ana, { topicId: rh });
    const r = await api.get('/api/metrics').set(s.admin.auth);
    expect(r.body.departments.find(d => d.department === 'Recursos Humanos')).toMatchObject({ resolved: 1, referred: 2, selfServicePct: 33.3 });
  });

  test('filtro por departamento', async () => {
    const fin = (await pool.query("SELECT id FROM departments WHERE name = 'Finanzas'")).rows[0].id;
    const r = await api.get('/api/metrics?departmentId=' + fin).set(s.admin.auth);
    expect(r.status).toBe(200);
    expect(r.body.departments).toHaveLength(1);
    expect(r.body.total.selfServicePct).toBe(60);
  });

  test('departamento inválido o inexistente → 400', async () => {
    expect((await api.get('/api/metrics?departmentId=abc').set(s.admin.auth)).status).toBe(400);
    expect((await api.get('/api/metrics?departmentId=9999').set(s.admin.auth)).status).toBe(400);
  });

  test('solo el administrador accede (solicitante y agente 403)', async () => {
    expect((await api.get('/api/metrics').set(s.maria.auth)).status).toBe(403);
    expect((await api.get('/api/metrics').set(s.agente1.auth)).status).toBe(403);
  });
});
