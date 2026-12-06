export type NuclearityPattern = 'N-S' | 'S-N' | 'N-N';

export type TagCategory = 'tantrayukti' | 'nyaya' | 'custom';

export interface TantraYuktiTag {
  id: string;
  number: number;
  sanskrit: string;
  iast: string;
  english: string;
  etymology: string;
  lexicon: string[];
  definitions: string[];
  concepts: string[];
  markers: string[];
  generalExamples: string[];
  classicalExamples: string[];
  defaultNuclearity: NuclearityPattern;
  category: TagCategory;
  isCustom?: boolean;
}

export interface SambandhaLink {
  id: string;
  srcId: string;
  targetId: string;
  srcPhrase: string;
  targetPhrase: string;
  tantrayuktiSambandha: string;
  nyayaSambandha: string;
  direction: string;
}

export interface CorpusSentence {
  id: string;
  relId: string;
  index: number;
  text: string;
  split?: string;
  treatiseTag?: string;
  tantrayuktiTags: string[];
  mimamsaTags: string[];
  words: string[];
  sambandhaLinks: SambandhaLink[];
}

export interface TagCount {
  tag: string;
  count: number;
}

export interface CorpusMeta {
  id: string;
  title: string;
  sanskritTitle: string;
  filename: string;
  sentenceCount: number;
  taggedSentenceCount: number;
  relationCount: number;
  vakyaTagCounts: TagCount[];
  sambandhaTagCounts: TagCount[];
}

export interface RstEdu {
  id: string;
  index: number; // 1-based EDU index
  text: string;
  vakyaTagId?: string;
  vakyaTagLabel: string;
  markersDetected: string[];
  notes?: string;
  sourceSentenceId?: string;
}

export interface RstNode {
  id: string;
  type: 'edu' | 'relation';
  eduId?: string;
  spanStart: number; // 1-based inclusive EDU index
  spanEnd: number; // 1-based inclusive EDU index
  relationTagId?: string;
  relationLabel?: string;
  nuclearity: NuclearityPattern | 'leaf';
  leftRole?: 'N' | 'S';
  rightRole?: 'N' | 'S';
  children?: [string, string];
  rationale?: string;
}

export interface RstTree {
  title: string;
  edus: RstEdu[];
  nodes: Record<string, RstNode>;
  rootIds: string[];
}

export type AssistantMode = 'translate' | 'tantrayukti' | 'grammar' | 'qa';

export interface AssistantRequest {
  mode: AssistantMode;
  text: string;
  question?: string;
  selectedEduText?: string;
  activeTags?: string[];
  corpusContext?: string;
}
