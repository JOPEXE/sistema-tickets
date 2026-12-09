import { Router } from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pool } from '../db.js';
import { wrap } from '../middleware/auth.js';
import { FINAL, HttpError, loadTicket, relation } from '../services/ticketState.js';

// Mensajes (RF12), adjuntos (RF13) y valoración (RF16). Se monta en /api/tickets.
export const ticketExtras = Router();
// Descarga de adjuntos. Se monta en /api/attachments.
export const attachmentRoutes = Router();

const bad = msg => new HttpError(400, msg);
const idOf = req => Number(req.params.id);

// Participante (solicitante dueño o agente asignado) o administrador (solo lectura)
async function access(req, { write = false } = {}) {
  const t = await loadTicket(idOf(req));
  const rel = relation(t, req.user);
  const ok = write ? rel === 'requester' || rel === 'agent' : rel !== null;
  if (!ok) throw new HttpError(403, 'No tienes permiso para este ticket');
  if (write && FINAL.includes(t.status)) throw new HttpError(409, `El ticket está ${t.status.toLowerCase()}; ya no admite cambios`);
  return t;
}

// ---- RF12 mensajes ----
const MSG_SQL = `SELECT m.id, m.body, m.created_at AS "createdAt", u.name AS author, u.role AS "authorRole"
  FROM ticket_messages m JOIN users u ON u.id = m.author_id WHERE m.ticket_id = $1 ORDER BY m.created_at, m.id`;

ticketExtras.get('/:id/messages', wrap(async (req, res) => {
  const t = await access(req);
  res.json((await pool.query(MSG_SQL, [t.id])).rows);
}));

ticketExtras.post('/:id/messages', wrap(async (req, res) => {
  const t = await access(req, { write: true });
  const body = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
  if (!body) throw bad('Escribe un mensaje');
  if (body.length > 2000) throw bad('El mensaje no puede superar los 2000 caracteres');
  const { rows } = await pool.query(
    'INSERT INTO ticket_messages(ticket_id, author_id, body) VALUES ($1,$2,$3) RETURNING id', [t.id, req.user.id, body]);
  await pool.query('UPDATE tickets SET updated_at = now() WHERE id = $1', [t.id]);
  res.status(201).json((await pool.query(MSG_SQL.replace('WHERE m.ticket_id = $1', 'WHERE m.id = $1'), [rows[0].id])).rows[0]);
}));

// ---- RF13 adjuntos ----
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || './uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.pdf': 'application/pdf' };
const MAGIC = { 'image/png': '89504e47', 'image/jpeg': 'ffd8ff', 'application/pdf': '25504446' };
const FORMAT_MSG = 'Formato no permitido. Solo se aceptan archivos png, jpg o pdf';

const upload = multer({
  storage: multer.diskStorage({
    destination: UPLOAD_DIR,
    filename: (req, file, cb) => cb(null, crypto.randomUUID() + path.extname(file.originalname).toLowerCase()),
  }),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    const mime = TYPES[path.extname(file.originalname).toLowerCase()];
    cb(mime && mime === file.mimetype ? null : bad(FORMAT_MSG), !!(mime && mime === file.mimetype));
  },
}).single('file');

const ATT_SQL = `SELECT a.id, a.original_name AS name, a.mime_type AS "mimeType", a.size_bytes AS size,
  a.created_at AS "createdAt", u.name AS "uploadedBy", a.uploaded_by AS "uploadedById"
  FROM ticket_attachments a JOIN users u ON u.id = a.uploaded_by`;

ticketExtras.get('/:id/attachments', wrap(async (req, res) => {
  const t = await access(req);
  res.json((await pool.query(ATT_SQL + ' WHERE a.ticket_id = $1 ORDER BY a.id', [t.id])).rows);
}));

// Los permisos se validan antes de recibir el archivo
ticketExtras.post('/:id/attachments', wrap(async (req, res, next) => { req.ticket = await access(req, { write: true }); next(); }),
  (req, res, next) => upload(req, res, err => {
    if (!err) return next();
    if (err.code === 'LIMIT_FILE_SIZE') return next(bad('El archivo supera el máximo de 5 MB'));
    if (err instanceof multer.MulterError) return next(bad('Archivo inválido'));
    next(err);
  }),
  wrap(async (req, res) => {
    const f = req.file;
    if (!f) throw bad('Selecciona un archivo');
    // Verifica que el contenido coincida con el formato declarado
    const head = Buffer.alloc(4);
    const fd = fs.openSync(f.path, 'r'); fs.readSync(fd, head, 0, 4, 0); fs.closeSync(fd);
    if (!head.toString('hex').startsWith(MAGIC[f.mimetype])) { fs.unlink(f.path, () => {}); throw bad(FORMAT_MSG); }
    try {
      const { rows } = await pool.query(
        'INSERT INTO ticket_attachments(ticket_id, uploaded_by, original_name, stored_name, mime_type, size_bytes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
        [req.ticket.id, req.user.id, f.originalname.slice(0, 255), f.filename, f.mimetype, f.size]);
      res.status(201).json((await pool.query(ATT_SQL + ' WHERE a.id = $1', [rows[0].id])).rows[0]);
    } catch (e) { fs.unlink(f.path, () => {}); throw e; }
  }));

// Quien subió el archivo puede eliminarlo mientras el ticket no esté cerrado ni cancelado
ticketExtras.delete('/:id/attachments/:attId', wrap(async (req, res) => {
  const t = await access(req, { write: true });
  const attId = Number(req.params.attId);
  const a = Number.isInteger(attId)
    ? (await pool.query('SELECT * FROM ticket_attachments WHERE id = $1 AND ticket_id = $2', [attId, t.id])).rows[0] : null;
  if (!a) throw new HttpError(404, 'Archivo no encontrado');
  if (a.uploaded_by !== req.user.id) throw new HttpError(403, 'Solo quien subió el archivo puede eliminarlo');
  await pool.query('DELETE FROM ticket_attachments WHERE id = $1', [a.id]);
  await pool.query('UPDATE tickets SET updated_at = now() WHERE id = $1', [t.id]);
  fs.unlink(path.join(UPLOAD_DIR, path.basename(a.stored_name)), () => {});
  res.json({ ok: true });
}));

attachmentRoutes.get('/:id/download', wrap(async (req, res) => {
  const id = Number(req.params.id);
  const a = Number.isInteger(id) ? (await pool.query('SELECT * FROM ticket_attachments WHERE id = $1', [id])).rows[0] : null;
  if (!a) throw new HttpError(404, 'Archivo no encontrado');
  const t = await loadTicket(a.ticket_id);
  if (!relation(t, req.user)) throw new HttpError(403, 'No tienes permiso para ver este archivo');
  const file = path.join(UPLOAD_DIR, path.basename(a.stored_name));
  if (!fs.existsSync(file)) throw new HttpError(404, 'Archivo no encontrado');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.type(a.mime_type);
  res.download(file, a.original_name);
}));

// ---- RF16 valoración (opcional, una sola vez, solo ticket cerrado) ----
const score = (v, label) => {
  if (v === null || v === undefined || v === '') return null;
  if (!Number.isInteger(v) || v < 1 || v > 5) throw bad(`La valoración ${label} debe ser un número del 1 al 5`);
  return v;
};
ticketExtras.post('/:id/feedback', wrap(async (req, res) => {
  const t = await loadTicket(idOf(req));
  if (t.requester_id !== req.user.id) throw new HttpError(403, 'Solo el solicitante puede valorar el ticket');
  if (t.status !== 'Cerrado') throw new HttpError(409, 'Solo se puede valorar un ticket cerrado');
  const b = req.body || {};
  const bot = score(b.botScore, "del asistente"), agent = score(b.agentScore, "de la atención");
  const comment = typeof b.comment === 'string' ? b.comment.trim().slice(0, 1000) || null : null;
  if (bot === null && agent === null && !comment) throw bad('Indica al menos una valoración o un comentario');
  try {
    await pool.query('INSERT INTO feedback(ticket_id, bot_score, agent_score, comment) VALUES ($1,$2,$3,$4)', [t.id, bot, agent, comment]);
  } catch (e) {
    if (e.code === '23505') throw new HttpError(409, 'Ya valoraste este ticket');
    throw e;
  }
  res.status(201).json({ ok: true });
}));
