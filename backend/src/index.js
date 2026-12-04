import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { init } from './db.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import authRoutes from './routes/auth.js';
import catalogRoutes from './routes/catalog.js';
import ticketRoutes from './routes/tickets.js';
import interactionRoutes from './routes/interactions.js';
import { ticketExtras, attachmentRoutes } from './routes/ticketExtras.js';
import metricsRoutes from './routes/metrics.js';
import agentRoutes from './routes/agents.js';
import resourceRoutes from './routes/resources.js';

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '10kb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/catalog', requireAuth, catalogRoutes);
app.use('/api/tickets', requireAuth, ticketExtras);
app.use('/api/tickets', requireAuth, ticketRoutes);
app.use('/api/attachments', requireAuth, attachmentRoutes);
app.use('/api/agents', requireAuth, requireRole('administrador'), agentRoutes);
app.use('/api/metrics', requireAuth, requireRole('administrador'), metricsRoutes);
app.use('/api/interactions', requireAuth, interactionRoutes);
app.use('/api/resources', requireAuth, resourceRoutes);

app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') return res.status(400).json({ error: 'Solicitud inválida' });
  if (err.status && err.status < 500) return res.status(err.status).json({ error: err.message });
  console.error(err);
  res.status(500).json({ error: 'Error interno del servidor' });
});

const port = process.env.PORT || 3000;
init().then(() => app.listen(port, () => console.log('API lista en puerto ' + port))).catch(e => { console.error(e); process.exit(1); });
