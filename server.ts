import express from 'express';
import path from 'path';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const PORT = 3000;

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

// Security headers (iframe-compatible: intentionally omit X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), geolocation=(self), microphone=(self)');
  next();
});

// Health Check API
app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    mode: 'production-spa-firebase',
    timestamp: new Date().toISOString(),
  });
});

// Vite (dev) or Static SPA Middleware (production)
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`⚡ Servidor Run360X (Zero-Cost Local) ativo em http://0.0.0.0:${PORT}`);
  });
}

startServer();
