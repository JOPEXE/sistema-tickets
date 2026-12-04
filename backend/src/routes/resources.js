import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../resources');
const r = Router();

// PDF de ejemplo de los temas. Solo archivos que existan en backend/resources.
r.get('/:file', (req, res) => {
  const file = req.params.file;
  if (!/^[\w.-]+\.pdf$/.test(file) || file.includes('..')) return res.status(404).json({ error: 'Archivo no encontrado' });
  const full = path.join(DIR, file);
  if (path.dirname(full) !== DIR || !fs.existsSync(full)) return res.status(404).json({ error: 'Archivo no encontrado' });
  res.type('application/pdf').sendFile(full);
});

export default r;
