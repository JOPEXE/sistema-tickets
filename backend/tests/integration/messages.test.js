import { describeDb, loadApp, loginAll, createTicket } from './helpers.js';

describeDb('Integración: mensajes del ticket (RF12)', () => {
  let api, pool, s, id;
  const get = who => api.get(`/api/tickets/${id}/messages`).set(s[who].auth);
  const send = (who, body) => api.post(`/api/tickets/${id}/messages`).set(s[who].auth).send(body);

  beforeAll(async () => {
    ({ api, pool } = await loadApp());
    s = await loginAll(api);
    id = (await createTicket(api, s.pedro, { departmentId: 5 })).body.id;
    await api.patch(`/api/tickets/${id}/assign`).set(s.admin.auth).send({ agentId: s.agente1.user.id });
  });
  afterAll(() => pool.end());

  test('solicitante y agente participantes intercambian mensajes en orden', async () => {
    const a = await send('pedro', { body: 'Hola, no imprime' });
    expect(a.status).toBe(201);
    expect(a.body).toMatchObject({ body: 'Hola, no imprime', author: 'Pedro Rojas', authorRole: 'solicitante' });
    const b = await send('agente1', { body: '  Voy a revisarlo  ' });
    expect(b.status).toBe(201);
    expect(b.body).toMatchObject({ body: 'Voy a revisarlo', author: 'Carlos Muñoz', authorRole: 'agente' });
    const list = await get('pedro');
    expect(list.status).toBe(200);
    expect(list.body.map(m => m.body)).toEqual(['Hola, no imprime', 'Voy a revisarlo']);
    expect((await get('agente1')).body).toHaveLength(2);
  });

  test('el detalle del ticket incluye los mensajes', async () => {
    const d = await api.get('/api/tickets/' + id).set(s.pedro.auth);
    expect(d.body.messages).toHaveLength(2);
  });

  test('el administrador puede leer pero no escribir', async () => {
    expect((await get('admin')).status).toBe(200);
    expect((await send('admin', { body: 'hola' })).status).toBe(403);
  });

  test('un usuario ajeno no puede leer ni escribir (403)', async () => {
    for (const who of ['maria', 'agente2']) {
      expect((await get(who)).status).toBe(403);
      expect((await send(who, { body: 'intruso' })).status).toBe(403);
    }
    expect((await get('pedro')).body).toHaveLength(2);
  });

  test('sin sesión → 401', async () => {
    expect((await api.get(`/api/tickets/${id}/messages`)).status).toBe(401);
  });

  test.each([[{}], [{ body: '   ' }], [{ body: 5 }], [{ body: 'a'.repeat(2001) }]])('mensaje inválido %j → 400', async body => {
    expect((await send('pedro', body)).status).toBe(400);
  });

  test('ticket inexistente → 404', async () => {
    expect((await api.get('/api/tickets/999999/messages').set(s.pedro.auth)).status).toBe(404);
  });

  test('un ticket cerrado ya no admite mensajes (409) pero se siguen leyendo', async () => {
    await api.post(`/api/tickets/${id}/start`).set(s.agente1.auth);
    await api.post(`/api/tickets/${id}/resolve`).set(s.agente1.auth).send({ solution: 'Listo' });
    await api.post(`/api/tickets/${id}/confirm`).set(s.pedro.auth);
    expect((await send('pedro', { body: 'gracias' })).status).toBe(409);
    expect((await get('pedro')).body).toHaveLength(2);
  });
});
