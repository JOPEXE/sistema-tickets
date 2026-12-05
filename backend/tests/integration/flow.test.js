import { describeDb, loadApp, loginAll, topicId, createTicket } from './helpers.js';

describeDb('Integración: flujo completo de estados (RF11, RF14, RF15, RF16)', () => {
  let api, pool, s, topic;
  const post = (who, id, action, body) => api.post(`/api/tickets/${id}/${action}`).set(s[who].auth).send(body);
  const detail = async (who, id) => (await api.get('/api/tickets/' + id).set(s[who].auth)).body;
  const newTicket = async who => (await createTicket(api, s[who], { topicId: topic })).body;
  const assign = (id, who) => api.patch(`/api/tickets/${id}/assign`).set(s.admin.auth).send({ agentId: s[who].user.id });

  beforeAll(async () => {
    ({ api, pool } = await loadApp());
    s = await loginAll(api);
    topic = await topicId(api, s.pedro, 'Instalar impresora');
  });
  afterAll(() => pool.end());

  describe('camino feliz: asignar → iniciar → resolver → confirmar → valorar', () => {
    let id;
    test('asignar y comenzar atención', async () => {
      id = (await newTicket('pedro')).id;
      expect((await assign(id, 'agente1')).status).toBe(200);
      const res = await post('agente1', id, 'start');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true, status: 'En proceso' });
    });

    test('resolver sin solución → 400 y el estado no cambia', async () => {
      for (const body of [undefined, {}, { solution: '' }, { solution: '   ' }, { solution: 42 }]) {
        const res = await post('agente1', id, 'resolve', body);
        expect(res.status).toBe(400);
      }
      expect((await detail('agente1', id)).status).toBe('En proceso');
    });

    test('solución demasiado larga → 400', async () => {
      expect((await post('agente1', id, 'resolve', { solution: 'x'.repeat(4001) })).status).toBe(400);
    });

    test('resolver con solución → Resuelto y la solución queda guardada', async () => {
      const res = await post('agente1', id, 'resolve', { solution: '  Reinstalé el driver  ' });
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('Resuelto');
      const d = await detail('pedro', id);
      expect(d.solution).toBe('Reinstalé el driver');
      expect(d.resolvedAt).not.toBeNull();
      expect(d.allowedActions).toContain('confirm');
    });

    test('solo el solicitante confirma: el agente no puede (403)', async () => {
      expect((await post('agente1', id, 'confirm')).status).toBe(403);
    });

    test('confirmar → Cerrado', async () => {
      const res = await post('pedro', id, 'confirm');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('Cerrado');
      const d = await detail('pedro', id);
      expect(d.closedAt).not.toBeNull();
      expect(d.allowedActions).toContain('feedback');
      expect(d.allowedActions).not.toContain('message');
    });

    test('el historial guarda cada cambio con responsable y orden (RF15)', async () => {
      const d = await detail('admin', id);
      expect(d.history.map(h => [h.fromStatus, h.toStatus, h.changedBy])).toEqual([
        [null, 'Abierto', 'Pedro Rojas'],
        ['Abierto', 'Abierto', 'Administrador del Sistema'],
        ['Abierto', 'En proceso', 'Carlos Muñoz'],
        ['En proceso', 'Resuelto', 'Carlos Muñoz'],
        ['Resuelto', 'Cerrado', 'Pedro Rojas'],
      ]);
      for (const h of d.history) expect(new Date(h.createdAt).getTime()).not.toBeNaN();
    });

    test('valoración: puntaje fuera de rango o vacía → 400; ajeno 403', async () => {
      const f = (who, body) => api.post(`/api/tickets/${id}/feedback`).set(s[who].auth).send(body);
      expect((await f('pedro', { botScore: 6 })).status).toBe(400);
      expect((await f('pedro', { agentScore: 0 })).status).toBe(400);
      expect((await f('pedro', { botScore: 3.5 })).status).toBe(400);
      expect((await f('pedro', {})).status).toBe(400);
      expect((await f('maria', { botScore: 5 })).status).toBe(403);
      expect((await f('agente1', { botScore: 5 })).status).toBe(403);
    });

    test('primera valoración 201 y la segunda 409', async () => {
      const f = body => api.post(`/api/tickets/${id}/feedback`).set(s.pedro.auth).send(body);
      expect((await f({ botScore: 4, agentScore: 5, comment: 'Buen servicio' })).status).toBe(201);
      const second = await f({ botScore: 1 });
      expect(second.status).toBe(409);
      const d = await detail('pedro', id);
      expect(d.feedback).toMatchObject({ botScore: 4, agentScore: 5, comment: 'Buen servicio' });
      expect(d.allowedActions).not.toContain('feedback');
    });

    test('un ticket no cerrado no se puede valorar (409)', async () => {
      const t = await newTicket('pedro');
      expect((await api.post(`/api/tickets/${t.id}/feedback`).set(s.pedro.auth).send({ botScore: 5 })).status).toBe(409);
    });

    test('la valoración es opcional: un ticket cerrado sin valorar es válido', async () => {
      const t = await newTicket('pedro');
      await assign(t.id, 'agente1');
      await post('agente1', t.id, 'start');
      await post('agente1', t.id, 'resolve', { solution: 'ok' });
      expect((await post('pedro', t.id, 'confirm')).status).toBe(200);
      expect((await detail('pedro', t.id)).feedback).toBeNull();
    });
  });

  describe('transiciones inválidas', () => {
    let id;
    beforeAll(async () => { id = (await newTicket('pedro')).id; await assign(id, 'agente1'); });

    test.each([
      ['resolve desde Abierto (agente)', 'agente1', 'resolve', { solution: 'x' }],
      ['confirm desde Abierto (solicitante)', 'pedro', 'confirm', undefined],
    ])('%s → 409', async (_n, who, action, body) => {
      expect((await post(who, id, action, body)).status).toBe(409);
    });

    test('un agente que no es el asignado → 403', async () => {
      expect((await post('agente2', id, 'start')).status).toBe(403);
    });

    test('un solicitante ajeno no puede cancelar (403)', async () => {
      expect((await post('maria', id, 'cancel')).status).toBe(403);
    });

    test('el rol se valida en el backend: solicitante no puede start, agente no puede cancel (403)', async () => {
      expect((await post('pedro', id, 'start')).status).toBe(403);
      expect((await post('agente1', id, 'cancel')).status).toBe(403);
      expect((await post('admin', id, 'start')).status).toBe(403);
    });

    test('un ticket sin agente asignado no puede iniciarse (403)', async () => {
      const t = await newTicket('pedro');
      expect((await post('agente1', t.id, 'start')).status).toBe(403);
    });

    test('estados repetidos o saltos desde En proceso y Resuelto → 409', async () => {
      expect((await post('agente1', id, 'start')).status).toBe(200);
      expect((await post('agente1', id, 'start')).status).toBe(409);      // En proceso → En proceso
      expect((await post('pedro', id, 'cancel')).status).toBe(409);       // En proceso no se cancela
      expect((await post('pedro', id, 'confirm')).status).toBe(409);      // En proceso → Cerrado
      await post('agente1', id, 'resolve', { solution: 'ok' });
      expect((await post('agente1', id, 'resolve', { solution: 'otra' })).status).toBe(409);
      expect((await post('agente1', id, 'start')).status).toBe(409);
      expect((await post('pedro', id, 'cancel')).status).toBe(409);       // Resuelto no se cancela
      await post('pedro', id, 'confirm');
      for (const [who, action] of [['pedro', 'confirm'], ['pedro', 'cancel'], ['agente1', 'start']]) expect((await post(who, id, action)).status).toBe(409);
    });

    test('un rechazo no deja rastro en el historial (rollback)', async () => {
      const d = await detail('admin', id);
      expect(d.history.map(h => h.toStatus)).toEqual(['Abierto', 'Abierto', 'En proceso', 'Resuelto', 'Cerrado']);
    });

    test('ticket inexistente → 404', async () => {
      expect((await post('agente1', 999999, 'start')).status).toBe(404);
      expect((await post('pedro', 'abc', 'cancel')).status).toBe(404);
    });

    test('no se puede reasignar un ticket cerrado (409)', async () => {
      expect((await assign(id, 'agente2')).status).toBe(409);
    });
  });

  describe('camino de cancelación', () => {
    test('el solicitante cancela un ticket Abierto y queda Cancelado con historial', async () => {
      const t = await newTicket('maria');
      const res = await post('maria', t.id, 'cancel');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('Cancelado');
      const d = await detail('maria', t.id);
      expect(d.status).toBe('Cancelado');
      expect(d.history.map(h => [h.fromStatus, h.toStatus])).toEqual([[null, 'Abierto'], ['Abierto', 'Cancelado']]);
      expect(d.allowedActions).toEqual([]);
    });

    test('un ticket cancelado es final: no avanza, no se asigna ni se valora', async () => {
      const t = await newTicket('maria');
      await post('maria', t.id, 'cancel');
      expect((await post('maria', t.id, 'cancel')).status).toBe(409);
      expect((await post('maria', t.id, 'confirm')).status).toBe(409);
      expect((await assign(t.id, 'agente1')).status).toBe(409);
      expect((await api.post(`/api/tickets/${t.id}/feedback`).set(s.maria.auth).send({ botScore: 5 })).status).toBe(409);
    });

    test('se puede cancelar un ticket Abierto que ya tiene agente asignado', async () => {
      const t = await newTicket('maria');
      await assign(t.id, 'agente2');
      expect((await post('maria', t.id, 'cancel')).status).toBe(200);
    });
  });
});
