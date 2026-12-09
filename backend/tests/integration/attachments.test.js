import fs from 'node:fs';
import { describeDb, loadApp, loginAll, createTicket, PNG, JPG, PDF } from './helpers.js';

const binary = (res, cb) => { const c = []; res.on('data', d => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); };

describeDb('Integración: adjuntos (RF13)', () => {
  let api, pool, s, id, uploadDir;
  const upload = (who, buf, filename, contentType, ticket = id) =>
    api.post(`/api/tickets/${ticket}/attachments`).set(s[who].auth).attach('file', buf, { filename, contentType });
  const filesOnDisk = () => fs.readdirSync(uploadDir).length;
  const rows = async () => (await pool.query('SELECT count(*)::int n FROM ticket_attachments WHERE ticket_id = $1', [id])).rows[0].n;

  beforeAll(async () => {
    uploadDir = process.env.UPLOAD_DIR;
    ({ api, pool } = await loadApp());
    s = await loginAll(api);
    id = (await createTicket(api, s.pedro, { departmentId: 5 })).body.id;
    await api.patch(`/api/tickets/${id}/assign`).set(s.admin.auth).send({ agentId: s.agente1.user.id });
  });
  afterAll(() => pool.end());

  test('la carpeta de adjuntos de las pruebas es temporal', () => {
    expect(uploadDir).toMatch(/soporte-uploads-/);
    expect(filesOnDisk()).toBe(0);
  });

  test.each([
    ['png', PNG, 'captura.png', 'image/png'],
    ['jpg', JPG, 'foto.jpg', 'image/jpeg'],
    ['pdf', PDF, 'informe.pdf', 'application/pdf'],
  ])('sube un %s válido (201) y lo guarda en disco', async (_n, buf, name, type) => {
    const before = filesOnDisk();
    const res = await upload('pedro', buf, name, type);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ name, mimeType: type, size: buf.length, uploadedBy: 'Pedro Rojas' });
    expect(filesOnDisk()).toBe(before + 1);
  });

  test('el agente asignado también puede adjuntar', async () => {
    expect((await upload('agente1', PNG, 'evidencia.png', 'image/png')).status).toBe(201);
  });

  test('el listado de adjuntos y el detalle incluyen los archivos subidos', async () => {
    const list = await api.get(`/api/tickets/${id}/attachments`).set(s.pedro.auth);
    expect(list.status).toBe(200);
    expect(list.body.map(a => a.name)).toEqual(['captura.png', 'foto.jpg', 'informe.pdf', 'evidencia.png']);
    const d = await api.get('/api/tickets/' + id).set(s.pedro.auth);
    expect(d.body.attachments).toHaveLength(4);
  });

  describe('archivos rechazados (no se guardan ni en disco ni en la base)', () => {
    let rowsBefore, filesBefore;
    beforeEach(async () => { rowsBefore = await rows(); filesBefore = filesOnDisk(); });
    afterEach(async () => { expect(await rows()).toBe(rowsBefore); expect(filesOnDisk()).toBe(filesBefore); });

    test('.exe → 400', async () => {
      const res = await upload('pedro', Buffer.from('MZ\x90\x00binario'), 'virus.exe', 'application/octet-stream');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/png, jpg o pdf/);
    });

    test('.exe disfrazado con mimetype de imagen → 400', async () => {
      expect((await upload('pedro', Buffer.from('MZ'), 'virus.exe', 'image/png')).status).toBe(400);
    });

    test('texto renombrado a .png (firma inválida) → 400', async () => {
      const res = await upload('pedro', Buffer.from('esto no es una imagen'), 'falso.png', 'image/png');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/png, jpg o pdf/);
    });

    test('extensión permitida pero mimetype distinto → 400', async () => {
      expect((await upload('pedro', PNG, 'captura.png', 'application/pdf')).status).toBe(400);
    });

    test('archivo de texto .txt → 400', async () => {
      expect((await upload('pedro', Buffer.from('hola'), 'nota.txt', 'text/plain')).status).toBe(400);
    });

    test('más de 5 MB → 400', async () => {
      const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024)]);
      const res = await upload('pedro', big, 'grande.png', 'image/png');
      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/5 MB/);
    });

    test('sin archivo → 400', async () => {
      const res = await api.post(`/api/tickets/${id}/attachments`).set(s.pedro.auth).field('x', 'y');
      expect(res.status).toBe(400);
    });

    test('usuario ajeno no puede subir (403)', async () => {
      expect((await upload('maria', PNG, 'a.png', 'image/png')).status).toBe(403);
      expect((await upload('agente2', PNG, 'a.png', 'image/png')).status).toBe(403);
    });

    test('el administrador no puede adjuntar (403)', async () => {
      expect((await upload('admin', PNG, 'a.png', 'image/png')).status).toBe(403);
    });
  });

  test('un archivo justo de 5 MB sí se acepta', async () => {
    const exact = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 - PNG.length)]);
    expect(exact.length).toBe(5 * 1024 * 1024);
    expect((await upload('pedro', exact, 'limite.png', 'image/png')).status).toBe(201);
  });

  describe('descarga', () => {
    let attId;
    beforeAll(async () => {
      attId = (await pool.query("SELECT id FROM ticket_attachments WHERE original_name = 'informe.pdf'")).rows[0].id;
    });
    const dl = who => api.get(`/api/attachments/${attId}/download`).set(s[who].auth).buffer(true).parse(binary);

    test('los participantes y el administrador descargan con el nombre y contenido originales', async () => {
      for (const who of ['pedro', 'agente1', 'admin']) {
        const res = await dl(who);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/application\/pdf/);
        expect(res.headers['content-disposition']).toContain('informe.pdf');
        expect(res.headers['x-content-type-options']).toBe('nosniff');
        expect(Buffer.compare(res.body, PDF)).toBe(0);
      }
    });

    test('un usuario ajeno recibe 403', async () => {
      for (const who of ['maria', 'agente2']) expect((await dl(who)).status).toBe(403);
    });

    test('sin sesión 401; adjunto inexistente o id inválido 404', async () => {
      expect((await api.get(`/api/attachments/${attId}/download`)).status).toBe(401);
      expect((await api.get('/api/attachments/999999/download').set(s.pedro.auth)).status).toBe(404);
      expect((await api.get('/api/attachments/abc/download').set(s.pedro.auth)).status).toBe(404);
    });

    test('si el archivo desapareció del disco → 404', async () => {
      const { stored_name } = (await pool.query('SELECT stored_name FROM ticket_attachments WHERE id = $1', [attId])).rows[0];
      const p = `${uploadDir}/${stored_name}`;
      const keep = fs.readFileSync(p);
      fs.unlinkSync(p);
      try { expect((await dl('pedro')).status).toBe(404); } finally { fs.writeFileSync(p, keep); }
    });
  });

  describe('eliminar un adjunto', () => {
    let attId;
    const del = (who, att = attId, ticket = id) => api.delete(`/api/tickets/${ticket}/attachments/${att}`).set(s[who].auth);
    beforeAll(async () => { attId = (await upload('pedro', PNG, 'equivocado.png', 'image/png')).body.id; });

    test('el detalle indica quién subió cada archivo', async () => {
      const d = await api.get('/api/tickets/' + id).set(s.pedro.auth);
      expect(d.body.attachments.find(a => a.id === attId).uploadedById).toBe(s.pedro.user.id);
    });

    test.each(['agente1', 'admin', 'maria'])('%s no puede eliminar un archivo que no subió (403)', async who => {
      const files = filesOnDisk(), n = await rows();
      expect((await del(who)).status).toBe(403);
      expect(await rows()).toBe(n);
      expect(filesOnDisk()).toBe(files);
    });

    test('un id inexistente o inválido responde 404', async () => {
      expect((await del('pedro', 999999)).status).toBe(404);
      expect((await del('pedro', 'abc')).status).toBe(404);
    });

    test('quien lo subió lo elimina: se borra de la base y del disco', async () => {
      const files = filesOnDisk(), n = await rows();
      const res = await del('pedro');
      expect(res.status).toBe(200);
      expect(await rows()).toBe(n - 1);
      expect(filesOnDisk()).toBe(files - 1);
      const list = await api.get(`/api/tickets/${id}/attachments`).set(s.pedro.auth);
      expect(list.body.map(a => a.name)).not.toContain('equivocado.png');
      expect((await api.get(`/api/attachments/${attId}/download`).set(s.pedro.auth)).status).toBe(404);
      expect((await del('pedro')).status).toBe(404);
    });
  });

  test('un ticket cerrado ya no admite adjuntos ni eliminarlos (409)', async () => {
    await api.post(`/api/tickets/${id}/start`).set(s.agente1.auth);
    await api.post(`/api/tickets/${id}/resolve`).set(s.agente1.auth).send({ solution: 'ok' });
    await api.post(`/api/tickets/${id}/confirm`).set(s.pedro.auth);
    expect((await upload('pedro', PNG, 'tarde.png', 'image/png')).status).toBe(409);
    const own = (await pool.query('SELECT id FROM ticket_attachments WHERE ticket_id = $1 AND uploaded_by = $2 LIMIT 1', [id, s.pedro.user.id])).rows[0].id;
    expect((await api.delete(`/api/tickets/${id}/attachments/${own}`).set(s.pedro.auth)).status).toBe(409);
  });
});
