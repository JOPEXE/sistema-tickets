import { describeDb, loadApp, loginAll, topicId } from './helpers.js';

describeDb('Integración: asistente y catálogo (RF03, RF05, RF06)', () => {
  let api, pool, s;
  beforeAll(async () => { ({ api, pool } = await loadApp()); s = await loginAll(api); });
  afterAll(() => pool.end());

  test('el catálogo trae 5 departamentos con categorías y temas', async () => {
    const res = await api.get('/api/catalog').set(s.maria.auth);
    expect(res.status).toBe(200);
    expect(res.body.map(d => d.name).sort()).toEqual(['Finanzas', 'Marketing', 'Mantenimiento', 'Recursos Humanos', 'TI'].sort());
    for (const d of res.body) {
      expect(d).toEqual(expect.objectContaining({ id: expect.any(Number), icon: expect.any(String), categories: expect.any(Array) }));
      expect(d.categories.length).toBeGreaterThan(0);
      const topics = d.categories.flatMap(c => c.topics);
      expect(topics.length).toBeGreaterThanOrEqual(2);
      expect(topics.some(t => t.isCritical)).toBe(true); // al menos un tema crítico por área
      for (const t of topics) {
        expect(t).toEqual(expect.objectContaining({
          id: expect.any(Number), title: expect.any(String), answerType: expect.stringMatching(/^(texto|guia|pdf)$/),
          answer: expect.any(String), steps: expect.any(Array), isCritical: expect.any(Boolean),
        }));
      }
    }
  });

  test('un tema de tipo guía trae pasos y uno de tipo PDF trae su URL', async () => {
    const res = await api.get('/api/catalog').set(s.maria.auth);
    const topics = res.body.flatMap(d => d.categories.flatMap(c => c.topics));
    const guia = topics.find(t => t.title === 'Reembolso de gastos');
    expect(guia.answerType).toBe('guia');
    expect(guia.steps.length).toBeGreaterThan(1);
    const pdf = topics.find(t => t.title === 'Instalar impresora');
    expect(pdf.answerType).toBe('pdf');
    expect(pdf.pdfUrl).toBe('/api/resources/instalar-impresora.pdf');
    const red = topics.find(t => t.title === 'Sin acceso a la red');
    expect(red.isCritical).toBe(true);
  });

  test('el PDF de ejemplo se entrega con sesión y no con rutas peligrosas', async () => {
    const ok = await api.get('/api/resources/instalar-impresora.pdf').set(s.maria.auth);
    expect(ok.status).toBe(200);
    expect(ok.headers['content-type']).toMatch(/application\/pdf/);
    expect((await api.get('/api/resources/instalar-impresora.pdf')).status).toBe(401);
    expect((await api.get('/api/resources/inexistente.pdf').set(s.maria.auth)).status).toBe(404);
    expect((await api.get('/api/resources/..%2Fpackage.json').set(s.maria.auth)).status).toBe(404);
  });

  test('interacción resuelta por autogestión se registra (201)', async () => {
    const id = await topicId(api, s.maria, 'Reembolso de gastos');
    const before = (await pool.query("SELECT count(*)::int n FROM interactions WHERE result = 'resuelta' AND topic_id = $1", [id])).rows[0].n;
    const res = await api.post('/api/interactions/resolved').set(s.maria.auth).send({ topicId: id });
    expect(res.status).toBe(201);
    expect(res.body).toEqual({ ok: true });
    const after = (await pool.query("SELECT count(*)::int n FROM interactions WHERE result = 'resuelta' AND topic_id = $1", [id])).rows[0].n;
    expect(after).toBe(before + 1);
  });

  test('una consulta resuelta no crea ticket', async () => {
    const id = await topicId(api, s.ana, 'Certificado de antigüedad');
    const before = (await pool.query('SELECT count(*)::int n FROM tickets')).rows[0].n;
    await api.post('/api/interactions/resolved').set(s.ana.auth).send({ topicId: id });
    expect((await pool.query('SELECT count(*)::int n FROM tickets')).rows[0].n).toBe(before);
  });

  test.each([[{}], [{ topicId: 'abc' }], [{ topicId: 99999 }]])('tema inválido %j → 400', async body => {
    expect((await api.post('/api/interactions/resolved').set(s.maria.auth).send(body)).status).toBe(400);
  });

  test('solo el solicitante registra interacciones (agente 403)', async () => {
    const id = await topicId(api, s.maria, 'Reembolso de gastos');
    expect((await api.post('/api/interactions/resolved').set(s.agente1.auth).send({ topicId: id })).status).toBe(403);
  });
});
