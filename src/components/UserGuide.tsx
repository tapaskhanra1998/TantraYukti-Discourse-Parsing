import { BookOpen, Download, GitBranch, Sparkles, Tag } from 'lucide-react';

const STEPS = [
  {
    step: '01',
    title: 'Enter or Upload Untagged Sanskrit',
    icon: Sparkles,
    summary:
      'Paste Sanskrit prose or śāstra sentences in Tantra-Parser, pick a sample passage, or upload a .txt file. Click "Parse & Tag Discourse" for automatic EDU segmentation, TantraYukti tagging, and tree building, or click "Segment by Daṇḍa (।)" to annotate manually.',
  },
  {
    step: '02',
    title: 'Inspect, Edit & Link Discourse Nodes',
    icon: GitBranch,
    summary:
      'Click any EDU leaf or relation node in the tree to edit its Sanskrit span, split/add/remove EDUs, switch nuclearity (N-S, S-N, N-N), or add notes. When unlinked spans exist, select two adjacent spans using their link icons to merge them.',
  },
  {
    step: '03',
    title: 'Select, Edit & Create TantraYukti Tags',
    icon: Tag,
    summary:
      'Use "Select / Add Tag" in the inspector to assign any of the 40 TantraYuktis or add custom tags. Visit the Tagset Lexicon tab anytime to search definitions, markers, and classical examples or edit tag metadata.',
  },
  {
    step: '04',
    title: 'Export Graphs & Tagged Corpora',
    icon: Download,
    summary:
      'Download the discourse graph as standalone SVG or high-DPI PNG from the tree header, or export/copy structured discourse output in IKML and JSON formats.',
  },
  {
    step: '05',
    title: 'Use the AI Sanskrit Assistant',
    icon: BookOpen,
    summary:
      'Click the AI Sanskrit Assistant button in the top-right corner for word-by-word padaccheda, English translation, sandhi & anvaya ordering, TantraYukti rationale, or custom questions.',
  },
];

export function UserGuide() {
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-2">
        <h1 className="text-lg font-bold text-slate-900">
          How to Use Tantra-Parser
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Tantra-Parser segments Sanskrit passages into Elementary Discourse Units (EDUs), assigns classical TantraYukti tags, and constructs interactive Nucleus–Satellite rhetorical trees.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-3">
        {STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <section
              key={item.step}
              className="bg-white border border-slate-200 rounded-lg p-5 flex items-start gap-4"
            >
              <div className="shrink-0 w-9 h-9 rounded-md bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-700">
                <Icon className="w-4 h-4" />
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-indigo-700">
                    STEP {item.step}
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900">
                    {item.title}
                  </h2>
                </div>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {item.summary}
                </p>
              </div>
            </section>
          );
        })}
      </div>

      <section className="bg-slate-50 border border-slate-200 rounded-lg px-5 py-3.5 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span>
          Tree notation: <strong className="text-slate-800">N-S</strong> (Left Nucleus),{' '}
          <strong className="text-slate-800">S-N</strong> (Right Nucleus),{' '}
          <strong className="text-slate-800">N-N</strong> (Multinuclear).
        </span>
        <span className="font-medium text-slate-800">
          Developed by Tapas Khanra
        </span>
      </section>
    </div>
  );
}
