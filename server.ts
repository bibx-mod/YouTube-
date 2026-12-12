import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { resolveVastForSpot } from './src/utils/vastResolver';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.set('trust proxy', true);

  app.get('/api/vast', async (req, res) => {
    try {
      const rawSpot = String(req.query.spot || '6156748');
      const provider = req.query.provider === 'onclicka' ? 'onclicka' : 'hilltopads';
      const ua = String(req.headers['user-agent'] || '');
      const referer = String(req.headers['referer'] || req.headers['origin'] || '');
      const ip = String(req.ip || '');

      const resolved = await resolveVastForSpot(rawSpot, {
        userAgent: ua,
        clientIp: ip,
        referer,
        hopTimeoutMs: 3500,
        provider,
      });

      if (!resolved) {
        res.status(204).end();
        return;
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json(resolved);
    } catch {
      res.status(204).end();
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Server error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  const PORT = 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Sextub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
