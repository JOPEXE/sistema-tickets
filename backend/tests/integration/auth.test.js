import { describeDb, loadApp, PASSWORD, USERS, login } from './helpers.js';

describeDb('Integración: autenticación y roles (RF01, RF02)', () => {
  let api, pool, s;
  beforeAll(async () => { ({ api, pool } = await loadApp()); s = {}; for (const w of Object.keys(USERS)) s[w] = await login(api, w); });
  afterAll(() => pool.end());

  test('GET /api/health responde ok sin sesión', async () => {
    const res = await api.get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  test('login correcto devuelve token y usuario sin hash', async () => {
    const res = await api.post('/api/auth/login').send({ email: 'maria@demo.cl', password: PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.user).toMatchObject({ email: 'maria@demo.cl', role: 'solicitante', departmentName: 'Finanzas' });
    expect(res.body.user.password_hash).toBeUndefined();
  });

  test('el correo no distingue mayúsculas ni espacios', async () => {
    const res = await api.post('/api/auth/login').send({ email: '  MARIA@demo.cl ', password: PASSWORD });
    expect(res.status).toBe(200);
  });

  test('contraseña incorrecta → 401 sin token', async () => {
    const res = await api.post('/api/auth/login').send({ email: 'maria@demo.cl', password: 'incorrecta' });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe('Correo o contraseña incorrectos');
    expect(res.body.token).toBeUndefined();
  });

  test('usuario inexistente → 401', async () => {
    const res = await api.post('/api/auth/login').send({ email: 'nadie@demo.cl', password: PASSWORD });
    expect(res.status).toBe(401);
  });

  test('cuenta desactivada → 401', async () => {
    await pool.query("UPDATE users SET is_active = false WHERE email = 'ana@demo.cl'");
    try {
      const res = await api.post('/api/auth/login').send({ email: 'ana@demo.cl', password: PASSWORD });
      expect(res.status).toBe(401);
      // el token emitido antes de la desactivación tampoco sirve en /me
      const me = await api.get('/api/auth/me').set(s.ana.auth);
      expect(me.status).toBe(401);
    } finally {
      await pool.query("UPDATE users SET is_active = true WHERE email = 'ana@demo.cl'");
    }
  });

  test.each([
    [{}], [{ email: 'maria@demo.cl' }], [{ password: PASSWORD }], [{ email: '', password: '' }], [{ email: 123, password: PASSWORD }],
  ])('datos faltantes o inválidos %j → 400', async body => {
    const res = await api.post('/api/auth/login').send(body);
    expect(res.status).toBe(400);
  });

  test('GET /api/auth/me con token devuelve el usuario', async () => {
    const res = await api.get('/api/auth/me').set(s.pedro.auth);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ email: 'pedro@demo.cl', role: 'solicitante', departmentName: 'TI' });
  });

  test('GET /api/auth/me sin token o con token inválido → 401', async () => {
    expect((await api.get('/api/auth/me')).status).toBe(401);
    expect((await api.get('/api/auth/me').set('Authorization', 'Bearer basura')).status).toBe(401);
  });

  test('rutas protegidas sin token → 401', async () => {
    for (const url of ['/api/catalog', '/api/tickets/mine', '/api/metrics']) expect((await api.get(url)).status).toBe(401);
  });

  describe('control de rol en el backend (RF02)', () => {
    test('agente no puede crear tickets (403)', async () => {
      const res = await api.post('/api/tickets').set(s.agente1.auth)
        .send({ departmentId: 1, description: 'x', requestType: 'Incidencia', priority: 'Normal' });
      expect(res.status).toBe(403);
    });

    test('administrador no puede crear tickets (403)', async () => {
      const res = await api.post('/api/tickets').set(s.admin.auth)
        .send({ departmentId: 1, description: 'x', requestType: 'Incidencia', priority: 'Normal' });
      expect(res.status).toBe(403);
    });

    test('solicitante no puede ver indicadores ni listado completo ni agentes (403)', async () => {
      for (const url of ['/api/metrics', '/api/tickets', '/api/agents', '/api/tickets/assigned'])
        expect((await api.get(url).set(s.maria.auth)).status).toBe(403);
    });

    test('agente no puede ver indicadores ni listado completo (403)', async () => {
      for (const url of ['/api/metrics', '/api/tickets', '/api/agents', '/api/tickets/mine'])
        expect((await api.get(url).set(s.agente1.auth)).status).toBe(403);
    });

    test('administrador sí accede a indicadores, listado y agentes', async () => {
      for (const url of ['/api/metrics', '/api/tickets', '/api/agents']) expect((await api.get(url).set(s.admin.auth)).status).toBe(200);
    });

    test('ruta inexistente → 404 JSON', async () => {
      const res = await api.get('/api/no-existe');
      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });
  });
});
