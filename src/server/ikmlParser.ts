import fs from 'node:fs';
import path from 'node:path';
import type {
  CorpusMeta,
  CorpusSentence,
  SambandhaLink,
  TagCount,
} from '../shared/types.ts';

interface CorpusConfig {
  id: string;
  title: string;
  sanskritTitle: string;
  filename: string;
}

const CORPORA_CONFIG: CorpusConfig[] = [
  {
    id: 'tarkasangraha',
    title: 'Tarkasaṅgraha-Mūla',
    sanskritTitle: 'तर्कसङ्ग्रह-मूलम्',
    filename: 'Tarkasangraha-Moola_fea0413f.txt',
  },
  {
    id: 'tarkadeepika',
    title: 'Tarkadīpikā',
    sanskritTitle: 'तर्कदीपिका',
    filename: 'Tarkadeepika-all_c035d1a2.txt',
  },
  {
    id: 'mahabhashya',
    title: 'Vyākaraṇa-Mahābhāṣyam',
    sanskritTitle: 'व्याकरण-महाभाष्यम्',
    filename: 'Vyakarana-Mahabhashyam-all_87aabf77.txt',
  },
];

interface ParsedCorpus {
  meta: CorpusMeta;
  sentences: CorpusSentence[];
}

const corpusCache = new Map<string, ParsedCorpus>();

function countMapToSortedArray(map: Map<string, number>): TagCount[] {
  return Array.from(map.entries())
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count);
}

function parseIkmlCorpus(config: CorpusConfig): ParsedCorpus {
  const filePath = path.join(
    process.cwd(),
    'public',
    'assets',
    'aistudio',
    config.filename,
  );
  if (!fs.existsSync(filePath)) {
    throw new Error(`Corpus file not found: ${filePath}`);
  }

  const content = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n');
  const lines = content.split('\n');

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

    // New sentence [va id=... rel_id=...] <text>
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

    // Top-level words under [va]
    const paMatch = trimmed.match(/^\[pa\s+[^\]]+\]\s*(.+)$/);
    if (paMatch && indent <= vaIndent + 2) {
      const word = paMatch[1].trim();
      if (word) currentVa.words.push(word);
      activeBlock = 'none';
      continue;
    }

    // Direct attributes of [va]
    if (trimmed.startsWith('[.treatise_tag]')) {
      const val = trimmed.replace('[.treatise_tag]', '').trim();
      if (val && val !== '-') currentVa.treatiseTag = val;
      continue;
    }

    // [smb id=...] block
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

    // Sentence-level [tantrayukti ...], [mimamsa ...], [vyakarana ...]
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
    id: config.id,
    title: config.title,
    sanskritTitle: config.sanskritTitle,
    filename: config.filename,
    sentenceCount: sentences.length,
    taggedSentenceCount,
    relationCount: totalRelations,
    vakyaTagCounts: countMapToSortedArray(vakyaCounts),
    sambandhaTagCounts: countMapToSortedArray(sambandhaCounts),
  };

  return { meta, sentences };
}

export function getAllCorporaMeta(): CorpusMeta[] {
  return CORPORA_CONFIG.map((cfg) => {
    if (!corpusCache.has(cfg.id)) {
      corpusCache.set(cfg.id, parseIkmlCorpus(cfg));
    }
    return corpusCache.get(cfg.id)!.meta;
  });
}

export function queryCorpusSentences(
  corpusId: string,
  options: {
    q?: string;
    tag?: string;
    hasSambandha?: boolean;
    aroundId?: string;
    offset?: number;
    limit?: number;
  },
): { total: number; sentences: CorpusSentence[]; meta: CorpusMeta } {
  const cfg = CORPORA_CONFIG.find((c) => c.id === corpusId);
  if (!cfg) {
    throw new Error(`Unknown corpus: ${corpusId}`);
  }
  if (!corpusCache.has(cfg.id)) {
    corpusCache.set(cfg.id, parseIkmlCorpus(cfg));
  }
  const parsed = corpusCache.get(cfg.id)!;

  if (options.aroundId) {
    const idx = parsed.sentences.findIndex((s) => s.id === options.aroundId);
    if (idx !== -1) {
      const start = Math.max(0, idx - 3);
      const end = Math.min(parsed.sentences.length, idx + 6);
      return {
        total: parsed.sentences.length,
        sentences: parsed.sentences.slice(start, end),
        meta: parsed.meta,
      };
    }
  }

  let filtered = parsed.sentences;

  if (options.tag) {
    const tagLower = options.tag.toLowerCase();
    filtered = filtered.filter(
      (s) =>
        s.tantrayuktiTags.some((t) => t.toLowerCase().includes(tagLower)) ||
        s.sambandhaLinks.some(
          (l) =>
            l.tantrayuktiSambandha.toLowerCase().includes(tagLower) ||
            l.nyayaSambandha.toLowerCase().includes(tagLower),
        ),
    );
  }

  if (options.hasSambandha) {
    filtered = filtered.filter((s) => s.sambandhaLinks.length > 0);
  }

  if (options.q && options.q.trim()) {
    const qLower = options.q.trim().toLowerCase();
    filtered = filtered.filter(
      (s) =>
        s.text.toLowerCase().includes(qLower) ||
        s.id.toLowerCase().includes(qLower) ||
        (s.split && s.split.toLowerCase().includes(qLower)) ||
        s.tantrayuktiTags.some((t) => t.toLowerCase().includes(qLower)),
    );
  }

  const offset = Math.max(0, options.offset ?? 0);
  const limit = Math.min(100, Math.max(1, options.limit ?? 30));

  return {
    total: filtered.length,
    sentences: filtered.slice(offset, offset + limit),
    meta: parsed.meta,
  };
}
