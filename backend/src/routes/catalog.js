import { Router } from 'express';
import { pool } from '../db.js';
import { wrap } from '../middleware/auth.js';

const r = Router();

// RF03: departamentos → categorías → temas (con pasos de guía y PDF)
r.get('/', wrap(async (req, res) => {
  const { rows } = await pool.query(`
    SELECT d.id AS dept_id, d.name AS dept_name, d.icon, t.id, t.category, t.title, t.answer_type, t.answer,
      t.pdf_file, t.is_critical,
      COALESCE((SELECT json_agg(g.body ORDER BY g.step_order) FROM guide_steps g WHERE g.topic_id = t.id), '[]') AS steps
    FROM departments d LEFT JOIN topics t ON t.department_id = d.id ORDER BY d.id, t.category, t.id`);
  const depts = [];
  for (const row of rows) {
    let d = depts.find(x => x.id === row.dept_id);
    if (!d) depts.push(d = { id: row.dept_id, name: row.dept_name, icon: row.icon, categories: [] });
    if (!row.id) continue;
    let c = d.categories.find(x => x.name === row.category);
    if (!c) d.categories.push(c = { name: row.category, topics: [] });
    c.topics.push({
      id: row.id, title: row.title, answerType: row.answer_type, answer: row.answer, steps: row.steps,
      pdfUrl: row.pdf_file ? '/api/resources/' + row.pdf_file : null, isCritical: row.is_critical,
    });
  }
  res.json(depts);
}));

export default r;
