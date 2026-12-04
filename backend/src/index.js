import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import routes from './routes.js';
import { init } from './db.js';

const app = express();
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '10kb' }));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api', routes);
app.use((req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Error interno del servidor' }); });

const port = process.env.PORT || 3000;
init().then(() => app.listen(port, () => console.log('API lista en puerto ' + port))).catch(e => { console.error(e); process.exit(1); });
