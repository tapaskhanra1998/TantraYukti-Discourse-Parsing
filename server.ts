import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTantraYuktiTags } from './src/server/tyParser.ts';
import { getAllCorporaMeta, queryCorpusSentences } from './src/server/ikmlParser.ts';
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

// TantraYukti tagset with full details from uploaded file
app.get('/api/tags', (_req: Request, res: Response) => {
  try {
    const tags = loadTantraYuktiTags();
    res.json({ tags });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load tags';
    res.status(500).json({ error: message });
  }
});

// List all IKML corpora metadata & tag summaries
app.get('/api/corpora', (_req: Request, res: Response) => {
  try {
    const corpora = getAllCorporaMeta();
    res.json({ corpora });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load corpora';
    res.status(500).json({ error: message });
  }
});

// Query sentences in a corpus
app.get('/api/corpora/:id/sentences', (req: Request, res: Response) => {
  try {
    const corpusId = String(req.params.id || '');
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const tag = typeof req.query.tag === 'string' ? req.query.tag : undefined;
    const hasSambandha = req.query.hasSambandha === 'true';
    const aroundId =
      typeof req.query.aroundId === 'string' ? req.query.aroundId : undefined;
    const offset =
      typeof req.query.offset === 'string' ? Number(req.query.offset) : 0;
    const limit =
      typeof req.query.limit === 'string' ? Number(req.query.limit) : 30;

    const result = queryCorpusSentences(corpusId, {
      q,
      tag,
      hasSambandha,
      aroundId,
      offset: Number.isFinite(offset) ? offset : 0,
      limit: Number.isFinite(limit) ? limit : 30,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to query corpus';
    res.status(404).json({ error: message });
  }
});

// Auto-parse Sanskrit sentences into RST tree using Gemini + TantraYukti taxonomy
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
      corpusContext:
        typeof body.corpusContext === 'string' ? body.corpusContext : undefined,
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
