import 'dotenv/config';
import { init } from './db.js';
import app from './app.js';

const port = process.env.PORT || 3000;
init().then(() => app.listen(port, () => console.log('API lista en puerto ' + port))).catch(e => { console.error(e); process.exit(1); });
