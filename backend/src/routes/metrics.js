import { Router } from 'express';
import { pool } from '../db.js';
import { wrap } from '../middleware/auth.js';

const STATUSES = ['Abierto', 'En proceso', 'Resuelto', 'Cerrado', 'Cancelado'];
const r = Router();
const round = (v, n = 1) => (v === null ? null : Math.round(v * 10 ** n) / 10 ** n);

const empty = (id, name) => ({
  id, name, resolved: 0, referred: 0, tickets: Object.fromEntries(STATUSES.map(s => [s, 0])),
  hoursSum: 0, hoursN: 0, botSum: 0, botN: 0, agentSum: 0, agentN: 0,
});
const finish = m => ({
  departmentId: m.id, department: m.name,
  finished: m.resolved + m.referred, resolved: m.resolved, referred: m.referred,
  selfServicePct: m.resolved + m.referred ? round(100 * m.resolved / (m.resolved + m.referred)) : 0,
  tickets: m.tickets,
  avgResolutionHours: m.hoursN ? round(m.hoursSum / m.hoursN, 2) : null,
  avgBotScore: m.botN ? round(m.botSum / m.botN, 2) : null,
  avgAgentScore: m.agentN ? round(m.agentSum / m.agentN, 2) : null,
});

// RF17: indicadores por departamento y total (el montaje exige rol administrador)
r.get('/', wrap(async (req, res) => {
  let only = null;
  if (req.query.departmentId) {
    only = Number(req.query.departmentId);
    if (!Number.isInteger(only)) return res.status(400).json({ error: 'Área inválida' });
  }
  const deps = (await pool.query('SELECT id, name FROM departments WHERE ($1::int IS NULL OR id = $1) ORDER BY id', [only])).rows;
  if (only !== null && !deps.length) return res.status(400).json({ error: 'Área inválida' });
  const by = new Map(deps.map(d => [d.id, empty(d.id, d.name)]));

  // Consultas finalizadas: la interacción se atribuye al área del tema (o del ticket si no hay tema)
  const inter = await pool.query(
    `SELECT COALESCE(tp.department_id, t.department_id, u.department_id) AS dep, i.result, count(*)::int AS n
     FROM interactions i JOIN users u ON u.id = i.user_id LEFT JOIN topics tp ON tp.id = i.topic_id LEFT JOIN tickets t ON t.id = i.ticket_id
     GROUP BY 1, 2`);
  for (const x of inter.rows) if (by.has(x.dep)) by.get(x.dep)[x.result === 'resuelta' ? 'resolved' : 'referred'] += x.n;

  const tk = await pool.query(
    `SELECT department_id AS dep, status, count(*)::int AS n,
       sum(EXTRACT(EPOCH FROM (resolved_at - created_at)) / 3600) FILTER (WHERE resolved_at IS NOT NULL) AS hsum,
       count(*) FILTER (WHERE resolved_at IS NOT NULL)::int AS hn
     FROM tickets GROUP BY 1, 2`);
  for (const x of tk.rows) {
    const m = by.get(x.dep); if (!m) continue;
    m.tickets[x.status] += x.n; m.hoursSum += Number(x.hsum || 0); m.hoursN += x.hn;
  }

  const fb = await pool.query(
    `SELECT t.department_id AS dep, sum(f.bot_score)::int AS bs, count(f.bot_score)::int AS bn,
       sum(f.agent_score)::int AS asum, count(f.agent_score)::int AS an
     FROM feedback f JOIN tickets t ON t.id = f.ticket_id GROUP BY 1`);
  for (const x of fb.rows) {
    const m = by.get(x.dep); if (!m) continue;
    m.botSum += x.bs || 0; m.botN += x.bn; m.agentSum += x.asum || 0; m.agentN += x.an;
  }

  // Total: suma de los acumulados (los promedios se ponderan por cantidad)
  const total = empty(null, 'Total');
  for (const m of by.values()) {
    for (const k of ['resolved', 'referred', 'hoursSum', 'hoursN', 'botSum', 'botN', 'agentSum', 'agentN']) total[k] += m[k];
    for (const s of STATUSES) total.tickets[s] += m.tickets[s];
  }
  res.json({ departments: [...by.values()].map(finish), total: finish(total) });
}));

export default r;
