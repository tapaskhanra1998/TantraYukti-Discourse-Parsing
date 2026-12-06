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
const HOST = process.env.HOST || '0.0.0.0';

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

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`TantraYukti Discourse Studio listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
