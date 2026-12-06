import { GoogleGenAI, Type } from '@google/genai';
import type {
  AssistantRequest,
  NuclearityPattern,
  RstEdu,
  RstNode,
  RstTree,
  TantraYuktiTag,
} from '../shared/types.ts';
import { retrieveCorpusExemplars } from './ikmlParser.ts';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please set it in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ParsedEduRaw {
  text: string;
  vakyaTag: string;
  markersDetected: string[];
  notes: string;
}

interface ParsedMergeRaw {
  leftStart: number;
  leftEnd: number;
  rightStart: number;
  rightEnd: number;
  nuclearity: NuclearityPattern;
  relationTag: string;
  rationale: string;
}

interface ParsedRstRaw {
  title: string;
  edus: ParsedEduRaw[];
  merges: ParsedMergeRaw[];
}

function buildValidatedRstTree(
  raw: ParsedRstRaw,
  availableTags: TantraYuktiTag[],
): RstTree {
  const matchTag = (label: string): TantraYuktiTag | undefined => {
    const norm = label.toLowerCase().trim();
    return availableTags.find(
      (t) =>
        norm.includes(t.sanskrit.toLowerCase()) ||
        norm.includes(t.iast.toLowerCase()) ||
        norm.includes(t.english.toLowerCase()) ||
        t.sanskrit.toLowerCase().includes(norm),
    );
  };

  const edus: RstEdu[] = raw.edus.map((e, idx) => {
    const matched = matchTag(e.vakyaTag);
    return {
      id: `edu-${idx + 1}`,
      index: idx + 1,
      text: e.text.trim(),
      vakyaTagId: matched?.id,
      vakyaTagLabel: matched
        ? `${matched.sanskrit} (${matched.english})`
        : e.vakyaTag || 'उद्देश (Mention in brief)',
      markersDetected: Array.isArray(e.markersDetected) ? e.markersDetected : [],
      notes: e.notes || '',
    };
  });

  const nodes: Record<string, RstNode> = {};
  const activeRoots: RstNode[] = edus.map((edu) => {
    const node: RstNode = {
      id: `node-edu-${edu.index}`,
      type: 'edu',
      eduId: edu.id,
      spanStart: edu.index,
      spanEnd: edu.index,
      nuclearity: 'leaf',
      relationTagId: edu.vakyaTagId,
      relationLabel: edu.vakyaTagLabel,
    };
    nodes[node.id] = node;
    return node;
  });

  let relCounter = 1;

  const sortedMerges = [...(raw.merges || [])].sort(
    (a, b) => a.rightEnd - a.leftStart - (b.rightEnd - b.leftStart),
  );

  for (const merge of sortedMerges) {
    const leftIdx = activeRoots.findIndex(
      (n) => n.spanStart === merge.leftStart && n.spanEnd === merge.leftEnd,
    );
    const rightIdx = activeRoots.findIndex(
      (n) => n.spanStart === merge.rightStart && n.spanEnd === merge.rightEnd,
    );

    if (leftIdx !== -1 && rightIdx !== -1 && rightIdx === leftIdx + 1) {
      const leftNode = activeRoots[leftIdx];
      const rightNode = activeRoots[rightIdx];
      const matched = matchTag(merge.relationTag);
      const nuc: NuclearityPattern =
        merge.nuclearity === 'S-N' || merge.nuclearity === 'N-N'
          ? merge.nuclearity
          : 'N-S';

      const newNode: RstNode = {
        id: `node-rel-${relCounter++}`,
        type: 'relation',
        spanStart: leftNode.spanStart,
        spanEnd: rightNode.spanEnd,
        relationTagId: matched?.id,
        relationLabel: matched
          ? `${matched.sanskrit} (${matched.english})`
          : merge.relationTag || 'व्याख्यान (Explanatory exposition)',
        nuclearity: nuc,
        leftRole: nuc === 'S-N' ? 'S' : 'N',
        rightRole: nuc === 'N-S' ? 'S' : 'N',
        children: [leftNode.id, rightNode.id],
        rationale: merge.rationale || '',
      };

      nodes[newNode.id] = newNode;
      activeRoots.splice(leftIdx, 2, newNode);
    }
  }

  while (activeRoots.length > 1) {
    const leftNode = activeRoots[0];
    const rightNode = activeRoots[1];
    const newNode: RstNode = {
      id: `node-rel-${relCounter++}`,
      type: 'relation',
      spanStart: leftNode.spanStart,
      spanEnd: rightNode.spanEnd,
      relationTagId: 'ty-36',
      relationLabel: 'समुच्चय (Collection, combination, multitude)',
      nuclearity: 'N-N',
      leftRole: 'N',
      rightRole: 'N',
      children: [leftNode.id, rightNode.id],
      rationale: 'Connected adjacent top-level discourse spans.',
    };
    nodes[newNode.id] = newNode;
    activeRoots.splice(0, 2, newNode);
  }

  return {
    title: raw.title || 'Sanskrit RST Discourse Tree',
    edus,
    nodes,
    rootIds: activeRoots.map((n) => n.id),
  };
}

export async function parseSanskritRst(
  text: string,
  tags: TantraYuktiTag[],
  existingEdus?: string[],
): Promise<RstTree> {
  const ai = getAiClient();

  const tagReference = tags
    .slice(0, 50)
    .map(
      (t) =>
        `${t.number}. ${t.sanskrit} (${t.iast}) — ${t.english}. Markers: ${t.markers.slice(0, 8).join(', ')}. Default: ${t.defaultNuclearity}`,
    )
    .join('\n');

  // Retrieve private few-shot exemplars from server-side tagged corpora
  const exemplars = retrieveCorpusExemplars(text, 5);
  const exemplarSection =
    exemplars.length > 0
      ? `\nReference Annotated Discourse Patterns (from internal TantraYukti corpora):\n${exemplars
          .map((ex, i) => {
            const lines = ex.sentences
              .map((s) => {
                const tagStr = s.tantrayuktiTags.join(', ') || 'untagged';
                const smbStr = s.sambandhaLinks
                  .map(
                    (l) =>
                      `[link: ${l.relation}${l.srcPhrase ? ` (${l.srcPhrase} -> ${l.targetPhrase})` : ''}]`,
                  )
                  .join(' ');
                return `  - "${s.text}" => [${tagStr}] ${smbStr}`;
              })
              .join('\n');
            return `Pattern ${i + 1}:\n${lines}`;
          })
          .join('\n')}`
      : '';

  const edusInstruction =
    existingEdus && existingEdus.length > 0
      ? `Use these EXACT pre-segmented EDUs (${existingEdus.length} units) in order without merging or splitting them:\n${existingEdus
          .map((e, i) => `EDU ${i + 1}: ${e}`)
          .join('\n')}`
      : `Segment the untagged Sanskrit passage into Elementary Discourse Units (EDUs / vākyas / clauses). Typically split on danda (। / ॥), semicolons, or clear subordinate/main clause boundaries (e.g., यदि...तर्हि, ननु...चेत् न, तस्मात्..., इति...).`;

  const prompt = `Perform Rhetorical Structure Theory (RST) discourse parsing on the following untagged Sanskrit input using the TantraYukti tagset and reference corpus patterns.

TantraYukti Tagset Reference:
${tagReference}
${exemplarSection}

${edusInstruction}

Instructions:
1. Produce numbered EDUs (1..N). For each EDU, assign the most accurate vākya-level TantraYukti tag, any Sanskrit discourse markers detected, and a brief gloss/role note.
2. Construct a projective binary RST tree combining adjacent spans bottom-up until all EDUs 1..N form a single root span.
   - Each merge step combines adjacent span [leftStart..leftEnd] and [rightStart..rightEnd] where rightStart = leftEnd + 1.
   - Set nuclearity: "N-S" (left is Nucleus, right is Satellite), "S-N" (left is Satellite, right is Nucleus, e.g. pūrvapakṣa before uttarapakṣa, or adhikaraṇa before body), or "N-N" (Multinuclear, e.g. samuccaya or vikalpa).
   - Pick relationTag from the TantraYukti tagset above (format: "<Sanskrit> (<English>)").
   - Provide a concise scholarly rationale explaining the Sanskrit discourse relation.

Untagged Sanskrit Input:
${text}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are an expert scholar of Sanskrit computational linguistics, Nyāya-Śāstra, Vyākaraṇa, and Rhetorical Structure Theory (RST) using TantraYukti discourse relations. Generalize from the provided reference patterns to accurately tag and parse unseen Sanskrit sentences. Always output strictly valid JSON matching the schema.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: {
            type: Type.STRING,
            description: 'Short descriptive title for the parsed passage.',
          },
          edus: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                vakyaTag: { type: Type.STRING },
                markersDetected: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                notes: { type: Type.STRING },
              },
              required: ['text', 'vakyaTag', 'markersDetected', 'notes'],
            },
          },
          merges: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                leftStart: { type: Type.INTEGER },
                leftEnd: { type: Type.INTEGER },
                rightStart: { type: Type.INTEGER },
                rightEnd: { type: Type.INTEGER },
                nuclearity: { type: Type.STRING },
                relationTag: { type: Type.STRING },
                rationale: { type: Type.STRING },
              },
              required: [
                'leftStart',
                'leftEnd',
                'rightStart',
                'rightEnd',
                'nuclearity',
                'relationTag',
                'rationale',
              ],
            },
          },
        },
        required: ['title', 'edus', 'merges'],
      },
    },
  });

  const jsonStr = (response.text ?? '{}').trim();
  const parsed = JSON.parse(jsonStr) as ParsedRstRaw;
  if (!parsed.edus || parsed.edus.length === 0) {
    throw new Error('Model returned no discourse units for the provided text.');
  }

  return buildValidatedRstTree(parsed, tags);
}

export async function askSanskritAssistant(
  req: AssistantRequest,
): Promise<{ answer: string }> {
  const ai = getAiClient();

  let taskPrompt = '';
  switch (req.mode) {
    case 'translate':
      taskPrompt = `Provide:
1. Word-by-word padaccheda (sandhi/samāsa split) with brief grammatical glosses.
2. Clear, accurate English translation.
3. Short note on the overall philosophical or grammatical intent.`;
      break;
    case 'grammar':
      taskPrompt = `Provide:
1. Padaccheda (sandhi & samāsa vigraha).
2. Anvaya (syntactic prose word order).
3. Key vibhakti, lakāra, and kāraka relationships.`;
      break;
    case 'tantrayukti':
      taskPrompt = `Analyze the discourse structure using TantraYukti:
1. Identify the primary TantraYukti devices and discourse markers present.
2. Explain Nucleus–Satellite (or Multinuclear) RST relationships across the clauses.
3. Reference traditional Śāstra conventions where relevant.`;
      break;
    case 'qa':
    default:
      taskPrompt = req.question?.trim()
        ? `Answer the researcher's question clearly and rigorously:\n${req.question}`
        : 'Translate and explain the Sanskrit text.';
      break;
  }

  const fullPrompt = `${taskPrompt}

Primary Sanskrit Passage:
${req.text}
${req.selectedEduText ? `\nFocused Span / EDU:\n${req.selectedEduText}` : ''}
${req.activeTags && req.activeTags.length > 0 ? `\nCurrently Applied Tags: ${req.activeTags.join(', ')}` : ''}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: fullPrompt,
    config: {
      systemInstruction:
        'You are a scholarly Sanskrit linguistics & TantraYukti research assistant. Be concise, accurate, and clear. Use Devanagari, IAST transliteration where helpful, and plain structured sections without filler.',
    },
  });

  return {
    answer: response.text?.trim() || 'No response generated.',
  };
}
