import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NuclearityPattern, TantraYuktiTag } from '../shared/types.ts';

const MODULE_DIR = path.dirname(fileURLToPath(import.meta.url));

const DEFAULT_NUCLEARITY_MAP: Record<number, NuclearityPattern> = {
  1: 'S-N',  // atītāvekṣaṇa (past ref context -> current statement)
  2: 'N-S',  // atideśa (base rule -> extension)
  3: 'S-N',  // adhikaraṇa (topic frame -> body)
  4: 'N-S',  // anāgatāvekṣaṇa (statement -> future ref)
  5: 'N-S',  // anumata (main view -> consent/cited view)
  6: 'N-S',  // apadeśa (claim -> reason)
  7: 'N-S',  // apavarga (general rule -> exception)
  8: 'N-S',  // arthāpatti (explicit -> implied)
  9: 'N-S',  // uttarapakṣa (refutation/nucleus -> objection or vice versa; when paired after purvapaksha S-N handles order)
  10: 'S-N', // uddeśa (brief mention -> detailed elaboration)
  11: 'N-S', // uddhāra
  12: 'N-S', // upadeśa
  13: 'N-S', // upamāna
  14: 'N-S', // ūhya
  15: 'N-S', // ekānta
  16: 'N-S', // dṛṣṭānta (claim -> example)
  17: 'N-S', // nidarśana (claim -> illustration)
  18: 'N-S', // niyoga
  19: 'N-S', // nirṇaya
  20: 'N-S', // nirdeśa
  21: 'N-S', // nirvacana
  22: 'N-S', // naikānta
  23: 'N-S', // padārtha
  24: 'S-N', // pūrvapakṣa (objection -> reply)
  25: 'N-S', // pratyutsāra
  26: 'N-S', // pradeśa
  27: 'S-N', // prayojana (purpose -> treatise/action)
  28: 'S-N', // prasaṅga (situation -> rule)
  29: 'N-N', // yoga (conjunction/coordination)
  30: 'N-S', // vākyaśeṣa
  31: 'N-N', // vikalpa (alternative)
  32: 'N-S', // vidhāna
  33: 'N-S', // viparyaya
  34: 'N-S', // vyākhyāna
  35: 'S-N', // saṃśaya (doubt -> resolution)
  36: 'N-N', // samuccaya (collection/multinuclear)
  37: 'N-S', // sambhava
  38: 'N-S', // svasaṃjñā
  39: 'N-S', // hetvartha (claim -> cause)
  40: 'S-N', // pratipraśna (counter-question -> answer)
};

let cachedTags: TantraYuktiTag[] | null = null;

function cleanLine(line: string): string {
  return line.replace(/^\s*(?:\d+\.\s*|\*\s*)/, '').trim();
}

export function loadTantraYuktiTags(): TantraYuktiTag[] {
  if (cachedTags) return cachedTags;

  const candidates = [
    path.join(process.cwd(), 'public', 'assets', 'aistudio', 'TYs_with_details_a7394da4.txt'),
    path.resolve(MODULE_DIR, '..', '..', 'public', 'assets', 'aistudio', 'TYs_with_details_a7394da4.txt'),
  ];
  const filePath = candidates.find((p) => fs.existsSync(p));

  if (!filePath) {
    throw new Error(`TantraYukti details file not found at ${candidates.join(' or ')}`);
  }

  const raw = fs.readFileSync(filePath, 'utf-8').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');

  const headerRegex =
    /^\s*(\d+)\.\s+([^\s]+)\s+([a-zA-Zāīūṛṝḷḹṅñṭḍṇśṣḥṃṁ-]+)\s+\(([^)]+)\)\s*$/;

  const entries: TantraYuktiTag[] = [];
  let current: TantraYuktiTag | null = null;
  let section:
    | 'none'
    | 'etymology'
    | 'lexicon'
    | 'synonyms'
    | 'definition'
    | 'concept'
    | 'markers'
    | 'examples_general'
    | 'examples_classical' = 'none';

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Stop before appendix abbreviations section
    if (trimmed.startsWith('2. A list of abbreviations')) {
      break;
    }

    const headerMatch = rawLine.match(headerRegex);
    if (headerMatch) {
      const num = Number(headerMatch[1]);
      if (num >= 1 && num <= 40) {
        if (current) entries.push(current);
        current = {
          id: `ty-${num}`,
          number: num,
          sanskrit: headerMatch[2].trim(),
          iast: headerMatch[3].trim(),
          english: headerMatch[4].trim(),
          etymology: '',
          lexicon: [],
          definitions: [],
          concepts: [],
          markers: [],
          generalExamples: [],
          classicalExamples: [],
          defaultNuclearity: DEFAULT_NUCLEARITY_MAP[num] ?? 'N-S',
          category: 'tantrayukti',
        };
        section = 'none';
        continue;
      }
    }

    if (!current) continue;

    if (/^\*?\s*\d*\.?\s*Etymology:/i.test(trimmed)) {
      section = 'etymology';
      const after = trimmed.replace(/^.*Etymology:\s*/i, '').trim();
      if (after) current.etymology = after;
      continue;
    }
    if (/^\*?\s*\d*\.?\s*Lexicon:/i.test(trimmed)) {
      section = 'lexicon';
      continue;
    }
    if (/Synonyms:/i.test(trimmed)) {
      section = 'synonyms';
      continue;
    }
    if (/^\*\s*Definition:/i.test(trimmed)) {
      section = 'definition';
      continue;
    }
    if (/^\*\s*Concept:/i.test(trimmed)) {
      section = 'concept';
      continue;
    }
    if (/^\*\s*Markers:/i.test(trimmed)) {
      section = 'markers';
      continue;
    }
    if (/^\*\s*Examples\s*-/i.test(trimmed)) {
      section = 'examples_classical';
      continue;
    }
    if (/^\d+\.\s*General:/i.test(trimmed)) {
      section = 'examples_general';
      continue;
    }
    if (/^\d+\.\s*Classical:/i.test(trimmed)) {
      section = 'examples_classical';
      continue;
    }

    // Skip sub-headings like "1. Terminologies Of Ayurveda:" or "1. Goldstucker:" or "1. Sanskrit:"
    if (
      /^\d+\.\s*(Terminologies Of Ayurveda|Goldstucker|Sanskrit|English|Description):?$/i.test(
        trimmed,
      ) ||
      /^\*\s*Description:/i.test(trimmed) ||
      /^\*\s*Sub-set:/i.test(trimmed)
    ) {
      continue;
    }

    const cleaned = cleanLine(trimmed);
    if (!cleaned || cleaned === '()' || cleaned === ':') continue;

    switch (section) {
      case 'etymology':
        current.etymology = current.etymology
          ? `${current.etymology} ${cleaned}`
          : cleaned;
        break;
      case 'lexicon':
        if (!/^\d+\.\s*$/.test(trimmed)) {
          current.lexicon.push(cleaned);
        }
        break;
      case 'definition':
        current.definitions.push(cleaned);
        break;
      case 'concept':
        current.concepts.push(cleaned);
        break;
      case 'markers': {
        const markerParts = cleaned
          .replace(/^[(]|[)]$/g, '')
          .split(/[,،]/)
          .map((m) => m.trim())
          .filter((m) => m.length > 0 && m !== '…' && m !== '...');
        for (const m of markerParts) {
          if (!current.markers.includes(m)) {
            current.markers.push(m);
          }
        }
        break;
      }
      case 'examples_general':
        current.generalExamples.push(cleaned);
        break;
      case 'examples_classical':
        current.classicalExamples.push(cleaned);
        break;
      default:
        break;
    }
  }

  if (current) entries.push(current);

  cachedTags = entries;
  return entries;
}
