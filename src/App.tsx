import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import type {
  CorpusSentence,
  RstTree,
  TantraYuktiTag,
} from './shared/types.ts';
import { buildTreeFromCorpusSentences } from './utils/rstHelpers.ts';
import { RstWorkspace } from './components/RstWorkspace.tsx';
import { CorporaBrowser } from './components/CorporaBrowser.tsx';
import { TagsetLexicon } from './components/TagsetLexicon.tsx';
import { AssistantDrawer } from './components/AssistantDrawer.tsx';

type ActiveTab = 'parser' | 'corpora' | 'lexicon';

const TAGS_STORAGE_KEY = 'tantrayukti_custom_tagset_v1';

const INITIAL_TREE: RstTree = {
  title: 'Tarkadīpikā: Maṅgala Pūrvapakṣa & Uttarapakṣa',
  edus: [
    {
      id: 'edu-1',
      index: 1,
      text: 'ननु मङ्गलस्य समाप्तिसाधनत्वं नास्ति ।',
      vakyaTagId: 'ty-24',
      vakyaTagLabel: 'पूर्वपक्ष (The prima facie argument or view of a question)',
      markersDetected: ['ननु'],
      notes: 'Raises prima facie objection questioning whether maṅgala ensures completion.',
    },
    {
      id: 'edu-2',
      index: 2,
      text: 'मङ्गले कृतेऽपि किरणवल्यादौ समाप्त्यदर्शनात्, मङ्गलाभावेऽपि कादम्बर्यादौ समाप्तिदर्शनाच्च अन्वयव्यतिरेकाभ्यां व्यभिचारादिति चेत् न ।',
      vakyaTagId: 'ty-6',
      vakyaTagLabel: 'अपदेश (Reference to add a reason or cause)',
      markersDetected: ['चेत्', 'न'],
      notes: 'Cites counter-evidence via anvaya-vyatireka and immediately rejects it.',
    },
    {
      id: 'edu-3',
      index: 3,
      text: 'किरणावल्यादौ विघ्नबाहुल्यात्समाप्त्यभावः ।',
      vakyaTagId: 'ty-9',
      vakyaTagLabel: 'उत्तरपक्ष (Reply to the objection)',
      markersDetected: [],
      notes: 'Explains Kiraṇāvalī incompletion due to abundant obstacles.',
    },
    {
      id: 'edu-4',
      index: 4,
      text: 'कादम्बर्यादौ ग्रन्थाद्वहिरेव मङ्गलं कृतमतो न व्यभिचारः ।',
      vakyaTagId: 'ty-39',
      vakyaTagLabel: 'हेत्वर्थ (Reason, Statement of cause, for, because)',
      markersDetected: ['अतः'],
      notes: 'Concludes no deviation because maṅgala was performed outside the text.',
    },
  ],
  nodes: {
    'node-edu-1': {
      id: 'node-edu-1',
      type: 'edu',
      eduId: 'edu-1',
      spanStart: 1,
      spanEnd: 1,
      nuclearity: 'leaf',
      relationTagId: 'ty-24',
      relationLabel: 'पूर्वपक्ष (The prima facie argument or view of a question)',
    },
    'node-edu-2': {
      id: 'node-edu-2',
      type: 'edu',
      eduId: 'edu-2',
      spanStart: 2,
      spanEnd: 2,
      nuclearity: 'leaf',
      relationTagId: 'ty-6',
      relationLabel: 'अपदेश (Reference to add a reason or cause)',
    },
    'node-edu-3': {
      id: 'node-edu-3',
      type: 'edu',
      eduId: 'edu-3',
      spanStart: 3,
      spanEnd: 3,
      nuclearity: 'leaf',
      relationTagId: 'ty-9',
      relationLabel: 'उत्तरपक्ष (Reply to the objection)',
    },
    'node-edu-4': {
      id: 'node-edu-4',
      type: 'edu',
      eduId: 'edu-4',
      spanStart: 4,
      spanEnd: 4,
      nuclearity: 'leaf',
      relationTagId: 'ty-39',
      relationLabel: 'हेत्वर्थ (Reason, Statement of cause, for, because)',
    },
    'node-rel-1': {
      id: 'node-rel-1',
      type: 'relation',
      spanStart: 1,
      spanEnd: 2,
      relationTagId: 'ty-6',
      relationLabel: 'अपदेश (Reference to add a reason or cause)',
      nuclearity: 'N-S',
      leftRole: 'N',
      rightRole: 'S',
      children: ['node-edu-1', 'node-edu-2'],
      rationale: 'EDU 2 supplies the anvaya-vyatireka cause supporting the objection in EDU 1.',
    },
    'node-rel-2': {
      id: 'node-rel-2',
      type: 'relation',
      spanStart: 3,
      spanEnd: 4,
      relationTagId: 'ty-36',
      relationLabel: 'समुच्चय (Collection, combination, multitude)',
      nuclearity: 'N-N',
      leftRole: 'N',
      rightRole: 'N',
      children: ['node-edu-3', 'node-edu-4'],
      rationale: 'Dual replies resolving both Kiraṇāvalī and Kādambarī counter-examples.',
    },
    'node-rel-3': {
      id: 'node-rel-3',
      type: 'relation',
      spanStart: 1,
      spanEnd: 4,
      relationTagId: 'ty-9',
      relationLabel: 'उत्तरपक्ष (Reply to the objection)',
      nuclearity: 'S-N',
      leftRole: 'S',
      rightRole: 'N',
      children: ['node-rel-1', 'node-rel-2'],
      rationale: 'Pūrvapakṣa span [1–2] resolved by the Siddhānta/Uttarapakṣa span [3–4].',
    },
  },
  rootIds: ['node-rel-3'],
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('parser');
  const [baseTags, setBaseTags] = useState<TantraYuktiTag[]>([]);
  const [tags, setTags] = useState<TantraYuktiTag[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [tagsError, setTagsError] = useState<string | null>(null);

  const [rstTree, setRstTree] = useState<RstTree>(INITIAL_TREE);
  const [treeKey, setTreeKey] = useState(0);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantPayload, setAssistantPayload] = useState<{
    text: string;
    selectedEduText?: string;
    activeTags?: string[];
    corpusContext?: string;
  }>({
    text: INITIAL_TREE.edus.map((e) => e.text).join(' '),
  });

  useEffect(() => {
    fetch('/api/tags')
      .then((res) => res.json())
      .then((data: { tags?: TantraYuktiTag[]; error?: string }) => {
        if (!data.tags) {
          throw new Error(data.error || 'Failed to load TantraYukti tagset');
        }
        setBaseTags(data.tags);
        try {
          const saved = localStorage.getItem(TAGS_STORAGE_KEY);
          if (saved) {
            const parsed = JSON.parse(saved) as TantraYuktiTag[];
            if (Array.isArray(parsed) && parsed.length > 0) {
              setTags(parsed);
              return;
            }
          }
        } catch {
          // Fall back to base tags
        }
        setTags(data.tags);
      })
      .catch((err) => {
        setTagsError(
          err instanceof Error ? err.message : 'Unable to load TantraYukti tags',
        );
      })
      .finally(() => setTagsLoading(false));
  }, []);

  const persistTags = (next: TantraYuktiTag[]) => {
    setTags(next);
    try {
      localStorage.setItem(TAGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  };

  const handleAddTag = (
    newTagInput: Omit<TantraYuktiTag, 'id' | 'number'>,
  ): TantraYuktiTag => {
    const nextNumber =
      tags.reduce((max, t) => (t.number > max ? t.number : max), 0) + 1;
    const created: TantraYuktiTag = {
      ...newTagInput,
      id: `custom-${Date.now()}`,
      number: nextNumber,
      isCustom: true,
    };
    persistTags([...tags, created]);
    return created;
  };

  const handleUpdateTag = (updated: TantraYuktiTag) => {
    persistTags(tags.map((t) => (t.id === updated.id ? updated : t)));
  };

  const handleResetTags = () => {
    localStorage.removeItem(TAGS_STORAGE_KEY);
    setTags(baseTags);
  };

  const handleLoadCorpusIntoRst = (
    sentences: CorpusSentence[],
    title: string,
  ) => {
    const tree = buildTreeFromCorpusSentences(sentences, tags, title);
    setRstTree(tree);
    setTreeKey((k) => k + 1);
    setActiveTab('parser');
  };

  const handleOpenAssistant = (payload: {
    text: string;
    selectedEduText?: string;
    activeTags?: string[];
    corpusContext?: string;
  }) => {
    setAssistantPayload(payload);
    setAssistantOpen(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('parser');
            }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            TantraYukti Studio
          </a>

          {/* Zone 2: Single-line Text Navigation Links */}
          <nav
            aria-label="Primary Workspace Views"
            className="flex items-center gap-6 text-sm font-medium"
          >
            <button
              type="button"
              onClick={() => setActiveTab('parser')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'parser'
                  ? 'border-indigo-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              RST Parser
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('corpora')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'corpora'
                  ? 'border-indigo-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Tagged Corpora
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('lexicon')}
              className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'lexicon'
                  ? 'border-indigo-700 text-slate-900'
                  : 'border-transparent text-slate-600 hover:text-slate-900'
              }`}
            >
              Tagset Lexicon
            </button>
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() =>
                handleOpenAssistant({
                  text: rstTree.edus.map((e) => e.text).join(' '),
                  activeTags: rstTree.edus
                    .map((e) => e.vakyaTagLabel)
                    .filter((l) => l && l !== 'Unassigned'),
                })
              }
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              Sanskrit Assistant
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-6 py-6">
        {tagsError && (
          <div className="mb-4 px-4 py-3 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg">
            {tagsError}
          </div>
        )}

        {tagsLoading ? (
          <div className="bg-white border border-slate-200 rounded-lg p-12 text-center text-sm text-slate-500">
            Loading TantraYukti tagset and discourse workspace...
          </div>
        ) : (
          <>
            {activeTab === 'parser' && (
              <RstWorkspace
                key={treeKey}
                tags={tags}
                tree={rstTree}
                onTreeChange={setRstTree}
                onAddTag={handleAddTag}
                onOpenAssistant={handleOpenAssistant}
              />
            )}

            {activeTab === 'corpora' && (
              <CorporaBrowser
                tags={tags}
                onAddTag={handleAddTag}
                onLoadIntoRst={handleLoadCorpusIntoRst}
                onOpenAssistant={handleOpenAssistant}
              />
            )}

            {activeTab === 'lexicon' && (
              <TagsetLexicon
                tags={tags}
                onUpdateTag={handleUpdateTag}
                onAddTag={handleAddTag}
                onResetTags={handleResetTags}
              />
            )}
          </>
        )}
      </main>

      <AssistantDrawer
        isOpen={assistantOpen}
        onClose={() => setAssistantOpen(false)}
        initialText={assistantPayload.text}
        selectedEduText={assistantPayload.selectedEduText}
        activeTags={assistantPayload.activeTags}
        corpusContext={assistantPayload.corpusContext}
      />
    </div>
  );
}
