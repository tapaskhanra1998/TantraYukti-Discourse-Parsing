import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  CorpusMeta,
  CorpusSentence,
  SambandhaLink,
  TagCount,
} from '../shared/types.ts';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

interface ParsedCorpus {
  meta: CorpusMeta;
  sentences: CorpusSentence[];
}

export interface CorpusExemplar {
  sentences: Array<{
    id: string;
    text: string;
    tantrayuktiTags: string[];
    sambandhaLinks: Array<{
      srcPhrase: string;
      targetPhrase: string;
      relation: string;
      direction: string;
    }>;
  }>;
}

const corpusCache = new Map<string, ParsedCorpus>();
let discoveredFilesSignature = '';

function countMapToSortedArray(map: Map<string, number>): TagCount[] {
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

function discoverIkmlFiles(): string[] {
  const dirs = Array.from(
    new Set([
      path.join(process.cwd(), 'public', 'assets', 'aistudio'),
      path.join(process.cwd(), 'data', 'corpora'),
      path.resolve(MODULE_DIR, '..', '..', 'public', 'assets', 'aistudio'),
      path.resolve(MODULE_DIR, '..', '..', 'data', 'corpora'),
    ]),
  );
  const files: string[] = [];
  const seenFiles = new Set<string>();

  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.txt') && !entry.endsWith('.ikml')) continue;
      const fullPath = path.resolve(dir, entry);
      if (seenFiles.has(fullPath)) continue;
      seenFiles.add(fullPath);
      if (!fs.statSync(fullPath).isFile()) continue;
      // Inspect first 1KB to confirm IKML [grantha] / [va id= format
      const fd = fs.openSync(fullPath, 'r');
      const buf = Buffer.alloc(1024);
      const bytesRead = fs.readSync(fd, buf, 0, 1024, 0);
      fs.closeSync(fd);
      const head = buf.subarray(0, bytesRead).toString('utf-8');
      if (head.includes('[grantha') || head.includes('[va id=')) {
        files.push(fullPath);
      }
    }
  }
  return files.sort();
}

function parseIkmlCorpusFile(filePath: string): ParsedCorpus {
  const content = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n');
  const lines = content.split('\n');
  const filename = path.basename(filePath);
  const id = filename.replace(/\.[^.]+$/, '');

  const sentences: CorpusSentence[] = [];
  const vakyaCounts = new Map<string, number>();
  const sambandhaCounts = new Map<string, number>();
  let totalRelations = 0;

  let currentVa: CorpusSentence | null = null;
  let vaIndent = -1;
  let activeBlock: 'none' | 'tantrayukti' | 'mimamsa' | 'vyakarana' | 'smb' = 'none';
  let activeSmb: SambandhaLink | null = null;
  let smbSubBlock: 'none' | 'tantrayukti' | 'nyaya' = 'none';

  const flushSmb = () => {
    if (currentVa && activeSmb) {
      if (
        activeSmb.tantrayuktiSambandha ||
        activeSmb.nyayaSambandha ||
        activeSmb.targetId
      ) {
        currentVa.sambandhaLinks.push(activeSmb);
        totalRelations += 1;
        if (activeSmb.tantrayuktiSambandha && activeSmb.tantrayuktiSambandha !== '-') {
          sambandhaCounts.set(
            activeSmb.tantrayuktiSambandha,
            (sambandhaCounts.get(activeSmb.tantrayuktiSambandha) ?? 0) + 1,
          );
        }
        if (activeSmb.nyayaSambandha && activeSmb.nyayaSambandha !== '-') {
          sambandhaCounts.set(
            activeSmb.nyayaSambandha,
            (sambandhaCounts.get(activeSmb.nyayaSambandha) ?? 0) + 1,
          );
        }
      }
      activeSmb = null;
      smbSubBlock = 'none';
    }
  };

  const flushVa = () => {
    flushSmb();
    if (currentVa) {
      sentences.push(currentVa);
      currentVa = null;
    }
    activeBlock = 'none';
  };

  for (const line of lines) {
    if (!line.trim()) continue;
    const indentMatch = line.match(/^(\s*)/);
    const indent = indentMatch ? indentMatch[1].length : 0;
    const trimmed = line.trim();

    const vaMatch = trimmed.match(
      /^\[va\s+id=([^\s\]]+)\s+rel_id=([^\]]+)\]\s*(.*)$/,
    );
    if (vaMatch) {
      flushVa();
      vaIndent = indent;
      currentVa = {
        id: vaMatch[1].trim(),
        relId: vaMatch[2].trim(),
        index: sentences.length + 1,
        text: vaMatch[3].trim(),
        tantrayuktiTags: [],
        mimamsaTags: [],
        words: [],
        sambandhaLinks: [],
      };
      continue;
    }

    if (!currentVa) continue;

    const paMatch = trimmed.match(/^\[pa\s+[^\]]+\]\s*(.+)$/);
    if (paMatch && indent <= vaIndent + 2) {
      const word = paMatch[1].trim();
      if (word) currentVa.words.push(word);
      activeBlock = 'none';
      continue;
    }

    if (trimmed.startsWith('[.treatise_tag]')) {
      const val = trimmed.replace('[.treatise_tag]', '').trim();
      if (val && val !== '-') currentVa.treatiseTag = val;
      continue;
    }

    const smbMatch = trimmed.match(/^\[smb\s+id=([^\s\]]+)[^\]]*\]/);
    if (smbMatch) {
      flushSmb();
      activeBlock = 'smb';
      smbSubBlock = 'none';
      activeSmb = {
        id: smbMatch[1].trim(),
        srcId: currentVa.id,
        targetId: '',
        srcPhrase: '',
        targetPhrase: '',
        tantrayuktiSambandha: '',
        nyayaSambandha: '',
        direction: 'forward',
      };
      continue;
    }

    if (activeBlock === 'smb' && activeSmb) {
      if (trimmed.startsWith('[tantrayukti')) {
        smbSubBlock = 'tantrayukti';
        continue;
      }
      if (trimmed.startsWith('[nyaya')) {
        smbSubBlock = 'nyaya';
        continue;
      }
      if (trimmed.startsWith('[.srcid]')) {
        activeSmb.srcId = trimmed.replace('[.srcid]', '').trim();
        continue;
      }
      if (trimmed.startsWith('[.targetid]')) {
        activeSmb.targetId = trimmed.replace('[.targetid]', '').trim();
        continue;
      }
      if (trimmed.startsWith('[.src_phrase]')) {
        activeSmb.srcPhrase = trimmed.replace('[.src_phrase]', '').trim();
        continue;
      }
      if (trimmed.startsWith('[.target_phrase]')) {
        activeSmb.targetPhrase = trimmed.replace('[.target_phrase]', '').trim();
        continue;
      }
      if (trimmed.startsWith('[.direction]')) {
        activeSmb.direction = trimmed.replace('[.direction]', '').trim();
        continue;
      }
      if (trimmed.startsWith('[.sambandha]')) {
        const val = trimmed.replace('[.sambandha]', '').trim();
        if (val && val !== '-') {
          if (smbSubBlock === 'tantrayukti') {
            activeSmb.tantrayuktiSambandha = val;
          } else {
            activeSmb.nyayaSambandha = val;
          }
        }
        continue;
      }
    }

    if (trimmed.startsWith('[tantrayukti') && indent <= vaIndent + 2) {
      flushSmb();
      activeBlock = 'tantrayukti';
      continue;
    }
    if (trimmed.startsWith('[mimamsa') && indent <= vaIndent + 2) {
      flushSmb();
      activeBlock = 'mimamsa';
      continue;
    }
    if (trimmed.startsWith('[vyakarana') && indent <= vaIndent + 2) {
      flushSmb();
      activeBlock = 'vyakarana';
      continue;
    }

    if (activeBlock === 'tantrayukti' && trimmed.startsWith('[.vakya]')) {
      const val = trimmed.replace('[.vakya]', '').trim();
      if (val && val !== '-' && !currentVa.tantrayuktiTags.includes(val)) {
        currentVa.tantrayuktiTags.push(val);
        vakyaCounts.set(val, (vakyaCounts.get(val) ?? 0) + 1);
      }
      continue;
    }

    if (activeBlock === 'mimamsa' && trimmed.startsWith('[.tatparya]')) {
      const val = trimmed.replace('[.tatparya]', '').trim();
      if (val && val !== '-' && !currentVa.mimamsaTags.includes(val)) {
        currentVa.mimamsaTags.push(val);
      }
      continue;
    }

    if (activeBlock === 'vyakarana' && trimmed.startsWith('[.split]')) {
      const val = trimmed.replace('[.split]', '').trim();
      if (val) currentVa.split = val;
      continue;
    }

    if (trimmed.startsWith('[.nyaya_sambandha]') && activeSmb) {
      const val = trimmed.replace('[.nyaya_sambandha]', '').trim();
      if (val && val !== '-') activeSmb.nyayaSambandha = val;
    }
  }

  flushVa();

  const taggedSentenceCount = sentences.filter(
    (s) => s.tantrayuktiTags.length > 0 || s.sambandhaLinks.length > 0,
  ).length;

  const meta: CorpusMeta = {
    id,
    title: filename,
    sanskritTitle: '',
    filename,
    sentenceCount: sentences.length,
    taggedSentenceCount,
    relationCount: totalRelations,
    vakyaTagCounts: countMapToSortedArray(vakyaCounts),
    sambandhaTagCounts: countMapToSortedArray(sambandhaCounts),
  };

  return { meta, sentences };
}

function ensureCorporaLoaded(): ParsedCorpus[] {
  const files = discoverIkmlFiles();
  const signature = files.join('|');
  if (signature !== discoveredFilesSignature) {
    corpusCache.clear();
    discoveredFilesSignature = signature;
  }

  return files.map((filePath) => {
    if (!corpusCache.has(filePath)) {
      corpusCache.set(filePath, parseIkmlCorpusFile(filePath));
    }
    return corpusCache.get(filePath)!;
  });
}

const DISCOURSE_MARKERS = [
  'ननु',
  'चेत्',
  'तर्हि',
  'तस्मात्',
  'अतः',
  'यथा',
  'इति',
  'अथ',
  'किम्',
  'वा',
  'न',
  'च',
  'यतः',
  'तत्र',
  'उक्तम्',
  'वक्ष्यति',
  'मते',
  'अपवाद',
  'लक्षण',
  'हेतु',
];

/**
 * Retrieves relevant multi-sentence annotated windows from the private IKML corpora
 * to serve as few-shot grounding exemplars when parsing unseen untagged Sanskrit input.
 */
export function retrieveCorpusExemplars(
  inputText: string,
  maxWindows = 6,
): CorpusExemplar[] {
  const corpora = ensureCorporaLoaded();
  if (corpora.length === 0) return [];

  const inputTokens = new Set(
    inputText
      .replace(/[।॥?!.,()]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2),
  );
  const inputMarkers = DISCOURSE_MARKERS.filter((m) => inputText.includes(m));

  interface ScoredWindow {
    score: number;
    tagKey: string;
    exemplar: CorpusExemplar;
  }

  const candidates: ScoredWindow[] = [];

  for (const corpus of corpora) {
    const sents = corpus.sentences;
    for (let i = 0; i < sents.length; i += 3) {
      const windowSlice = sents.slice(i, Math.min(sents.length, i + 4));
      const taggedCount = windowSlice.filter(
        (s) => s.tantrayuktiTags.length > 0,
      ).length;
      if (taggedCount < 2) continue;

      const joined = windowSlice.map((s) => s.text).join(' ');
      let score = 0;

      for (const marker of inputMarkers) {
        if (joined.includes(marker)) score += 3;
      }
      for (const tok of inputTokens) {
        if (joined.includes(tok)) score += 2;
      }
      // Prefer windows that demonstrate both vākya tags and sambandha links
      const smbCount = windowSlice.reduce(
        (acc, s) => acc + s.sambandhaLinks.length,
        0,
      );
      if (smbCount > 0) score += 2;
      score += taggedCount * 0.5;

      const primaryTag =
        windowSlice.find((s) => s.tantrayuktiTags.length > 0)?.tantrayuktiTags[0] ??
        'general';

      candidates.push({
        score,
        tagKey: primaryTag,
        exemplar: {
          sentences: windowSlice.map((s, idx) => ({
            id: `ex-${idx + 1}`,
            text: s.text,
            tantrayuktiTags: s.tantrayuktiTags,
            sambandhaLinks: s.sambandhaLinks
              .filter((l) => l.tantrayuktiSambandha || l.nyayaSambandha)
              .slice(0, 2)
              .map((l) => ({
                srcPhrase: l.srcPhrase,
                targetPhrase: l.targetPhrase,
                relation: l.tantrayuktiSambandha || l.nyayaSambandha,
                direction: l.direction,
              })),
          })),
        },
      });
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  // Pick top diverse exemplars across different TantraYukti tag categories
  const selected: CorpusExemplar[] = [];
  const seenPrimaryTags = new Set<string>();

  for (const cand of candidates) {
    if (selected.length >= maxWindows) break;
    if (!seenPrimaryTags.has(cand.tagKey) || selected.length >= maxWindows - 2) {
      seenPrimaryTags.add(cand.tagKey);
      selected.push(cand.exemplar);
    }
  }

  return selected;
}
