import { describeDb, loadApp, loginAll, topicId, createTicket } from './helpers.js';

describeDb('Integración: creación y consulta de tickets (RF06–RF10)', () => {
  let api, pool, s, finanzasTopic, redTopic;
  beforeAll(async () => {
    ({ api, pool } = await loadApp());
    s = await loginAll(api);
    finanzasTopic = await topicId(api, s.maria, 'Reembolso de gastos');
    redTopic = await topicId(api, s.pedro, 'Sin acceso a la red');
  });
  afterAll(() => pool.end());

  test('crea un ticket con código TCK-xxxx, estado Abierto e historial inicial', async () => {
    const res = await createTicket(api, s.maria, { topicId: finanzasTopic, guidanceReceived: 'Guía de reembolso' });
    expect(res.status).toBe(201);
    expect(res.body.code).toMatch(/^TCK-\d{4}$/);
    expect(res.body).toMatchObject({ status: 'Abierto', priority: 'Media', topic: 'Reembolso de gastos', department: 'Finanzas', agent: 'Sin asignar' });
    const h = await pool.query('SELECT from_status, to_status, changed_by FROM ticket_history WHERE ticket_id = $1', [res.body.id]);
    expect(h.rows).toEqual([{ from_status: null, to_status: 'Abierto', changed_by: s.maria.user.id }]);
    const i = await pool.query('SELECT result, topic_id FROM interactions WHERE ticket_id = $1', [res.body.id]);
    expect(i.rows).toEqual([{ result: 'derivada', topic_id: finanzasTopic }]);
  });

  test('un tema crítico fuerza prioridad Crítica aunque se envíe Baja', async () => {
    const res = await createTicket(api, s.pedro, { topicId: redTopic, priority: 'Baja' });
    expect(res.status).toBe(201);
    expect(res.body.priority).toBe('Crítica');
    expect(res.body.department).toBe('TI');
  });

  test('«Mi problema no aparece» (sin tema) usa el departamento indicado', async () => {
    const res = await createTicket(api, s.ana, { topicId: null, departmentId: 2 });
    expect(res.status).toBe(201);
    expect(res.body.topic).toBe('Mi problema no aparece');
    expect(res.body.department).toBe('Recursos Humanos');
  });

  test('misma Idempotency-Key devuelve el mismo ticket y no lo duplica', async () => {
    const key = 'clave-' + Date.now();
    const a = await createTicket(api, s.maria, { topicId: finanzasTopic }, key);
    const b = await createTicket(api, s.maria, { topicId: finanzasTopic }, key);
    expect(a.status).toBe(201);
    expect(b.status).toBe(200);
    expect(b.body.id).toBe(a.body.id);
    expect(b.body.code).toBe(a.body.code);
    expect((await pool.query('SELECT count(*)::int n FROM tickets WHERE idempotency_key = $1', [key])).rows[0].n).toBe(1);
  });

  test('sin Idempotency-Key se crean tickets distintos', async () => {
    const a = await createTicket(api, s.maria, { topicId: finanzasTopic });
    const b = await createTicket(api, s.maria, { topicId: finanzasTopic });
    expect(a.body.id).not.toBe(b.body.id);
    expect(a.body.code).not.toBe(b.body.code);
  });

  test('aviso de duplicados: lista los tickets abiertos propios del mismo tema y permite crear otro igual (RF08)', async () => {
    const topic = await topicId(api, s.ana, 'Solicitud de vacaciones');
    expect((await api.get('/api/tickets/duplicates?topicId=' + topic).set(s.ana.auth)).body).toEqual([]);
    const first = await createTicket(api, s.ana, { topicId: topic });
    const dup = await api.get('/api/tickets/duplicates?topicId=' + topic).set(s.ana.auth);
    expect(dup.status).toBe(200);
    expect(dup.body).toEqual([{ id: first.body.id, code: first.body.code, status: 'Abierto' }]);
    expect((await createTicket(api, s.ana, { topicId: topic })).status).toBe(201);
    // otro usuario no ve los duplicados de Ana
    expect((await api.get('/api/tickets/duplicates?topicId=' + topic).set(s.maria.auth)).body).toEqual([]);
    // un tema inválido devuelve lista vacía
    expect((await api.get('/api/tickets/duplicates?topicId=abc').set(s.ana.auth)).body).toEqual([]);
  });

  describe('validaciones del formulario', () => {
    test.each([
      ['descripción vacía', { description: '   ' }],
      ['descripción muy larga', { description: 'a'.repeat(2001) }],
      ['tipo inválido', { requestType: 'Otro' }],
      ['prioridad inválida', { priority: 'Urgente' }],
      ['prioridad antigua «Normal»', { priority: 'Normal' }],
      ['tema inexistente', { topicId: 99999 }],
      ['área inexistente', { topicId: null, departmentId: 99999 }],
      ['área inválida', { topicId: null, departmentId: 'x' }],
    ])('%s → 400 y no crea ticket', async (_n, over) => {
      const before = (await pool.query('SELECT count(*)::int n FROM tickets')).rows[0].n;
      const res = await createTicket(api, s.maria, over);
      expect(res.status).toBe(400);
      expect(res.body.error).toBeDefined();
      expect((await pool.query('SELECT count(*)::int n FROM tickets')).rows[0].n).toBe(before);
    });
  });

  describe('Mis tickets y detalle (RF09)', () => {
    let mariaTicket, pedroTicket;
    beforeAll(async () => {
      mariaTicket = (await createTicket(api, s.maria, { topicId: finanzasTopic, description: 'ticket de María' })).body;
      pedroTicket = (await createTicket(api, s.pedro, { topicId: redTopic, description: 'ticket de Pedro' })).body;
    });

    test('mine devuelve solo tickets propios, con código, tema, estado, prioridad y responsable', async () => {
      const res = await api.get('/api/tickets/mine').set(s.maria.auth);
      expect(res.status).toBe(200);
      const ids = res.body.map(t => t.id);
      expect(ids).toContain(mariaTicket.id);
      expect(ids).not.toContain(pedroTicket.id);
      expect(res.body[0]).toEqual(expect.objectContaining({
        code: expect.any(String), topic: expect.any(String), status: expect.any(String), priority: expect.any(String), agent: expect.any(String),
      }));
      const own = (await pool.query('SELECT id FROM tickets WHERE requester_id = $1', [s.maria.user.id])).rows.map(r => r.id).sort();
      expect([...ids].sort()).toEqual(own);
    });

    test('el solicitante dueño ve el detalle con historial y acciones permitidas', async () => {
      const res = await api.get('/api/tickets/' + mariaTicket.id).set(s.maria.auth);
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: mariaTicket.id, description: 'ticket de María', requester: 'María Soto' });
      expect(res.body.history).toHaveLength(1);
      expect(res.body.allowedActions).toEqual(expect.arrayContaining(['cancel', 'message', 'attach']));
      expect(res.body.requester_id).toBeUndefined();
    });

    test('otro solicitante recibe 403 al ver el detalle', async () => {
      expect((await api.get('/api/tickets/' + mariaTicket.id).set(s.pedro.auth)).status).toBe(403);
    });

    test('un agente no asignado recibe 403; el administrador puede verlo', async () => {
      expect((await api.get('/api/tickets/' + mariaTicket.id).set(s.agente1.auth)).status).toBe(403);
      expect((await api.get('/api/tickets/' + mariaTicket.id).set(s.admin.auth)).status).toBe(200);
    });

    test('ticket inexistente o id inválido → 404', async () => {
      expect((await api.get('/api/tickets/999999').set(s.admin.auth)).status).toBe(404);
      expect((await api.get('/api/tickets/abc').set(s.admin.auth)).status).toBe(404);
    });
  });

  describe('listado del administrador y asignación (RF10)', () => {
    test('los tickets críticos salen primero', async () => {
      await createTicket(api, s.maria, { topicId: finanzasTopic });
      await createTicket(api, s.pedro, { topicId: redTopic });
      const res = await api.get('/api/tickets?status=Abierto').set(s.admin.auth);
      expect(res.status).toBe(200);
      const prios = res.body.map(t => t.priority);
      const firstNoCritica = prios.findIndex(p => p !== 'Crítica');
      expect(firstNoCritica).toBeGreaterThan(0);
      expect(prios.slice(firstNoCritica)).not.toContain('Crítica');
    });

    test('acepta las 4 prioridades y el listado sigue el orden Crítica > Alta > Media > Baja', async () => {
      for (const priority of ['Baja', 'Media', 'Alta']) {
        const res = await createTicket(api, s.maria, { topicId: finanzasTopic, priority });
        expect(res.status).toBe(201);
        expect(res.body.priority).toBe(priority);
      }
      await createTicket(api, s.pedro, { topicId: redTopic });
      const rank = { 'Crítica': 4, Alta: 3, Media: 2, Baja: 1 };
      const res = await api.get('/api/tickets').set(s.admin.auth);
      const ranks = res.body.map(t => rank[t.priority]);
      expect(new Set(res.body.map(t => t.priority))).toEqual(new Set(['Crítica', 'Alta', 'Media', 'Baja']));
      expect(ranks).toEqual([...ranks].sort((a, b) => b - a));
    });

    test('filtros: estado inválido 400, unassigned y departamento', async () => {
      expect((await api.get('/api/tickets?status=Foo').set(s.admin.auth)).status).toBe(400);
      expect((await api.get('/api/tickets?departmentId=x').set(s.admin.auth)).status).toBe(400);
      const un = await api.get('/api/tickets?unassigned=1').set(s.admin.auth);
      expect(un.body.every(t => t.agentId === null)).toBe(true);
      const ti = await api.get('/api/tickets?departmentId=5').set(s.admin.auth);
      expect(ti.body.length).toBeGreaterThan(0);
      expect(ti.body.every(t => t.department === 'TI')).toBe(true);
    });

    test('asignar agente: deja nota en el historial, no cambia el estado y el solicitante ve al responsable', async () => {
      const t = (await createTicket(api, s.pedro, { topicId: redTopic })).body;
      const res = await api.patch(`/api/tickets/${t.id}/assign`).set(s.admin.auth).send({ agentId: s.agente1.user.id });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true, agent: 'Carlos Muñoz' });
      const d = (await api.get('/api/tickets/' + t.id).set(s.pedro.auth)).body;
      expect(d.status).toBe('Abierto');
      expect(d.agent).toBe('Carlos Muñoz');
      expect(d.history.at(-1)).toMatchObject({ fromStatus: 'Abierto', toStatus: 'Abierto', note: 'Asignado a Carlos Muñoz', changedBy: 'Administrador del Sistema' });
      const mine = (await api.get('/api/tickets/mine').set(s.pedro.auth)).body.find(x => x.id === t.id);
      expect(mine.agent).toBe('Carlos Muñoz');
    });

    test('asignar: agente inválido 400, no admin 403, id de agente de otro rol 400', async () => {
      const t = (await createTicket(api, s.pedro, { topicId: redTopic })).body;
      expect((await api.patch(`/api/tickets/${t.id}/assign`).set(s.admin.auth).send({})).status).toBe(400);
      expect((await api.patch(`/api/tickets/${t.id}/assign`).set(s.admin.auth).send({ agentId: s.maria.user.id })).status).toBe(400);
      expect((await api.patch(`/api/tickets/${t.id}/assign`).set(s.agente1.auth).send({ agentId: s.agente1.user.id })).status).toBe(403);
      expect((await api.patch('/api/tickets/999999/assign').set(s.admin.auth).send({ agentId: s.agente1.user.id })).status).toBe(404);
    });

    test('GET /api/agents lista los agentes activos', async () => {
      const res = await api.get('/api/agents').set(s.admin.auth);
      expect(res.body.map(a => a.name)).toEqual(['Camila Fuentes', 'Carlos Muñoz']);
    });

    test('el agente ve solo sus tickets asignados', async () => {
      const t = (await createTicket(api, s.pedro, { topicId: redTopic })).body;
      await api.patch(`/api/tickets/${t.id}/assign`).set(s.admin.auth).send({ agentId: s.agente2.user.id });
      const a2 = await api.get('/api/tickets/assigned').set(s.agente2.auth);
      expect(a2.body.map(x => x.id)).toContain(t.id);
      const a1 = await api.get('/api/tickets/assigned').set(s.agente1.auth);
      expect(a1.body.map(x => x.id)).not.toContain(t.id);
    });
  });
});
