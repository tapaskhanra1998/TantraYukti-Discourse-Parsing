import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTantraYuktiTags } from './src/server/tyParser.ts';
import { askSanskritAssistant, parseSanskritRst } from './src/server/geminiService.ts';
import type { AssistantRequest, TantraYuktiTag } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

// Public TantraYukti tagset with full details
app.get('/api/tags', (_req: Request, res: Response) => {
  try {
    const tags = loadTantraYuktiTags();
    res.json({ tags });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load tags';
    res.status(500).json({ error: message });
  }
});

// Parse unseen/untagged Sanskrit sentences into an RST tree + TantraYukti tags
// Grounded privately on the server using the tagged IKML corpora
app.post('/api/parse-rst', async (req: Request, res: Response) => {
  try {
    const body = req.body as {
      text?: unknown;
      existingEdus?: unknown;
      customTags?: unknown;
    };
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Sanskrit input text is required.' });
      return;
    }

    const baseTags = loadTantraYuktiTags();
    const customTags = Array.isArray(body?.customTags)
      ? (body.customTags as TantraYuktiTag[])
      : [];
    const mergedTags = [...baseTags, ...customTags];

    const existingEdus = Array.isArray(body?.existingEdus)
      ? body.existingEdus.filter((e): e is string => typeof e === 'string' && e.trim().length > 0)
      : undefined;

    const tree = await parseSanskritRst(text, mergedTags, existingEdus);
    res.json({ tree });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Failed to parse Sanskrit discourse';
    res.status(500).json({ error: message });
  }
});

// Sanskrit Translation & Discourse Assistant
app.post('/api/assistant', async (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<AssistantRequest>;
    const text = typeof body?.text === 'string' ? body.text.trim() : '';
    if (!text) {
      res.status(400).json({ error: 'Sanskrit text is required.' });
      return;
    }

    const result = await askSanskritAssistant({
      mode: body.mode ?? 'translate',
      text,
      question: typeof body.question === 'string' ? body.question : undefined,
      selectedEduText:
        typeof body.selectedEduText === 'string' ? body.selectedEduText : undefined,
      activeTags: Array.isArray(body.activeTags) ? body.activeTags : undefined,
    });
    res.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Assistant request failed';
    res.status(500).json({ error: message });
  }
});

function resolveDistDir(): string {
  const candidates = [
    path.join(__dirname, 'dist'),
    path.join(process.cwd(), 'dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return candidates[0];
}

function mountStaticFallback(distDir: string) {
  const distIndex = path.join(distDir, 'index.html');
  app.use(express.static(distDir));
  app.use((req: Request, res: Response, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    if (fs.existsSync(distIndex)) {
      res.sendFile(distIndex);
    } else {
      res.status(503).send('Application bundle is not built. Run npm run build.');
    }
  });
}

async function startServer() {
  const distDir = resolveDistDir();
  const hasBuiltClient = fs.existsSync(path.join(distDir, 'index.html'));

  const kService = process.env.K_SERVICE || '';
  const isCloudRunProd = Boolean(kService) && !kService.startsWith('ais-dev-');
  const isExplicitStart = process.env.npm_lifecycle_event === 'start';
  const isProdEnv = process.env.NODE_ENV === 'production';
  const isExplicitDev = process.env.npm_lifecycle_event === 'dev';

  const shouldUseViteDev =
    !isCloudRunProd &&
    !isExplicitStart &&
    !isProdEnv &&
    (isExplicitDev || (process.env.NODE_ENV === 'development' && !hasBuiltClient));

  if (shouldUseViteDev) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      console.warn('Vite dev middleware unavailable, falling back to static dist:', err);
      mountStaticFallback(distDir);
    }
  } else {
    mountStaticFallback(distDir);
  }

  app.listen(PORT, HOST, () => {
    console.log(`TantraYukti Discourse Studio listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
