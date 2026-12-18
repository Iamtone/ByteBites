import 'dotenv/config';
import express from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { initDb, pool } from './db.js';
import { readSession } from './auth.js';
import api from './routes.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        ...helmet.contentSecurityPolicy.getDefaultDirectives(),
        'img-src': ["'self'", 'data:', 'blob:'],
      },
    },
  })
);
// Basic CSRF protection: state-changing API calls must be JSON and, when the browser says
// where they came from, must come from this site.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (origin) {
    let host;
    try {
      host = new URL(origin).host;
    } catch {
      host = null;
    }
    if (host !== req.get('host')) return res.status(403).json({ error: 'Request blocked (wrong origin)' });
  }
  if (req.get('content-length') !== '0' && req.get('content-type') && !req.is('application/json')) {
    return res.status(415).json({ error: 'Requests must be JSON' });
  }
  next();
});
app.use(express.json({ limit: '12mb' }));
app.use((req, _res, next) => {
  req.body ??= {};
  next();
});
app.use(cookieParser());
app.use(readSession);

app.get('/healthz', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});
app.use('/api', api);

// Serve the built React frontend.
const dist = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist, { index: false, maxAge: '1h' }));
  app.get('/{*splat}', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Errors raised before the API router (bad JSON, body too large) and anything unexpected.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Upload too large. Try smaller design images.' });
  console.error(err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

const port = Number(process.env.PORT) || 3000;
initDb()
  .then(() => {
    const server = app.listen(port, () => console.log(`Candi Tattoo running on http://localhost:${port}`));
    // Let in-flight requests finish when the host restarts the app.
    process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))));
  })
  .catch((e) => {
    console.error('Failed to start:', e);
    process.exit(1);
  });
