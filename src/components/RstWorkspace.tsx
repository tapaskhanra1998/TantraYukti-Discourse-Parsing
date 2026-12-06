import { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  Copy,
  Download,
  FileUp,
  Link2,
  Loader2,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  NuclearityPattern,
  RstTree,
  TantraYuktiTag,
} from '../shared/types.ts';
import {
  createTreeFromEdus,
  exportTreeToIkml,
  linkAdjacentRoots,
  segmentSanskritText,
  unlinkRelationNode,
} from '../utils/rstHelpers.ts';
import { RstTreeCanvas } from './RstTreeCanvas.tsx';
import { TagSelector } from './TagSelector.tsx';

interface PresetExample {
  id: string;
  label: string;
  text: string;
}

const PRESET_EXAMPLES: PresetExample[] = [
  {
    id: 'mangala-debate',
    label: 'Maṅgala Vāda (Objection & Reply)',
    text: 'ननु मङ्गलस्य समाप्तिसाधनत्वं नास्ति । मङ्गले कृतेऽपि किरणवल्यादौ समाप्त्यदर्शनात्, मङ्गलाभावेऽपि कादम्बर्यादौ समाप्तिदर्शनाच्च अन्वयव्यतिरेकाभ्यां व्यभिचारादिति चेत् न । किरणावल्यादौ विघ्नबाहुल्यात्समाप्त्यभावः । कादम्बर्यादौ ग्रन्थाद्वहिरेव मङ्गलं कृतमतो न व्यभिचारः ।',
  },
  {
    id: 'sabdanusasana',
    label: 'Śabdānuśāsana (Topic, Definition & Doubt)',
    text: 'अथ शब्दानुशासनम् । अथेत्ययं शब्दोऽधिकारार्थः प्रयुज्यते । शब्दानुशासनं नाम शास्त्रमधिकृतं वेदितव्यम् । केषां शब्दानाम्? लौकिकानां वैदिकानां च ।',
  },
  {
    id: 'nyaya-hetu',
    label: 'Nyāya Inference (Thesis, Reason & Example)',
    text: 'पर्वतो वह्निमान् । धूमवत्त्वात् । यो यो धूमवान् स स वह्निमान् यथा महानसः । तथा चायम् । तस्मात् तथा ।',
  },
];

interface RstWorkspaceProps {
  tags: TantraYuktiTag[];
  tree: RstTree;
  onTreeChange: (nextTree: RstTree) => void;
  onAddTag: (newTag: Omit<TantraYuktiTag, 'id' | 'number'>) => TantraYuktiTag;
  onOpenAssistant: (payload: {
    text: string;
    selectedEduText?: string;
    activeTags?: string[];
  }) => void;
}

export function RstWorkspace({
  tags,
  tree,
  onTreeChange,
  onAddTag,
  onOpenAssistant,
}: RstWorkspaceProps) {
  const [inputText, setInputText] = useState(
    tree.edus.map((e) => e.text).join(' '),
  );
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    tree.rootIds[0] ?? 'node-edu-1',
  );
  const [selectedLinkRoots, setSelectedLinkRoots] = useState<string[]>([]);
  const [pendingLinkTagId, setPendingLinkTagId] = useState<string>('ty-9');
  const [pendingLinkNuclearity, setPendingLinkNuclearity] =
    useState<NuclearityPattern>('N-S');

  const [showTagSelector, setShowTagSelector] = useState(false);
  const [tagSelectorTarget, setTagSelectorTarget] = useState<'node' | 'link'>('node');
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [history, setHistory] = useState<RstTree[]>([]);
  const [copiedOutput, setCopiedOutput] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const commitTree = (next: RstTree) => {
    setHistory((prev) => [...prev.slice(-14), tree]);
    onTreeChange(next);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onTreeChange(prev);
  };

  const selectedNode = selectedNodeId ? tree.nodes[selectedNodeId] : undefined;
  const selectedEdu =
    selectedNode?.type === 'edu' && selectedNode.eduId
      ? tree.edus.find((e) => e.id === selectedNode.eduId)
      : undefined;

  const selectedTagDetails = useMemo(() => {
    const label = selectedNode?.relationLabel || selectedEdu?.vakyaTagLabel || '';
    const tagId = selectedNode?.relationTagId || selectedEdu?.vakyaTagId;
    return (
      tags.find((t) => t.id === tagId) ||
      tags.find(
        (t) =>
          label &&
          (label.includes(t.sanskrit) ||
            label.toLowerCase().includes(t.iast.toLowerCase())),
      )
    );
  }, [tags, selectedNode, selectedEdu]);

  const pendingLinkTag = useMemo(
    () => tags.find((t) => t.id === pendingLinkTagId) ?? tags[0],
    [tags, pendingLinkTagId],
  );

  const handleSegmentLocally = () => {
    const segments = segmentSanskritText(inputText);
    if (segments.length === 0) return;
    const nextTree = createTreeFromEdus(
      segments.map((text) => ({ text })),
      'Manual Sanskrit Segmentation',
    );
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    setSelectedNodeId('node-edu-1');
    setParseError(null);
  };

  const handleAutoParseRst = async (useExistingEdus = false) => {
    const textToParse = useExistingEdus
      ? tree.edus.map((e) => e.text).join(' ')
      : inputText.trim();

    if (!textToParse) {
      setParseError('Enter untagged Sanskrit text to parse.');
      return;
    }

    setIsParsing(true);
    setParseError(null);
    try {
      const res = await fetch('/api/parse-rst', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: textToParse,
          existingEdus: useExistingEdus
            ? tree.edus.map((e) => e.text)
            : undefined,
          customTags: tags.filter((t) => t.isCustom),
        }),
      });
      const data = (await res.json()) as { tree?: RstTree; error?: string };
      if (!res.ok || !data.tree) {
        throw new Error(data.error || `Parsing failed (${res.status})`);
      }
      commitTree(data.tree);
      setInputText(data.tree.edus.map((e) => e.text).join(' '));
      setSelectedLinkRoots([]);
      setSelectedNodeId(data.tree.rootIds[0] ?? 'node-edu-1');
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Tantra-Parser failed');
    } finally {
      setIsParsing(false);
    }
  };

  const handleUploadUntaggedFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const cleaned = text.trim();
    if (cleaned) {
      setInputText(cleaned);
      const segments = segmentSanskritText(cleaned);
      const nextTree = createTreeFromEdus(
        segments.map((seg) => ({ text: seg })),
        file.name,
      );
      commitTree(nextTree);
      setSelectedNodeId('node-edu-1');
      setSelectedLinkRoots([]);
    }
    e.target.value = '';
  };

  const handleLoadPreset = (preset: PresetExample) => {
    setInputText(preset.text);
    const segments = segmentSanskritText(preset.text);
    const nextTree = createTreeFromEdus(
      segments.map((text) => ({ text })),
      preset.label,
    );
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    setSelectedNodeId('node-edu-1');
    setParseError(null);
  };

  const handleToggleLinkRoot = (rootId: string) => {
    setSelectedLinkRoots((prev) => {
      if (prev.includes(rootId)) return prev.filter((id) => id !== rootId);
      if (prev.length >= 2) return [prev[1], rootId];
      return [...prev, rootId];
    });
  };

  const canLinkSelected = useMemo(() => {
    if (selectedLinkRoots.length !== 2) return false;
    const n1 = tree.nodes[selectedLinkRoots[0]];
    const n2 = tree.nodes[selectedLinkRoots[1]];
    if (!n1 || !n2) return false;
    const [left, right] = n1.spanStart < n2.spanStart ? [n1, n2] : [n2, n1];
    return left.spanEnd + 1 === right.spanStart;
  }, [selectedLinkRoots, tree.nodes]);

  const handleConfirmLink = () => {
    if (!canLinkSelected || !pendingLinkTag) return;
    const label = `${pendingLinkTag.sanskrit} (${pendingLinkTag.english})`;
    const nextTree = linkAdjacentRoots(
      tree,
      selectedLinkRoots[0],
      selectedLinkRoots[1],
      pendingLinkNuclearity,
      pendingLinkTag.id,
      label,
    );
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    const newRoot = nextTree.rootIds.find(
      (id) => !tree.rootIds.includes(id),
    );
    if (newRoot) setSelectedNodeId(newRoot);
  };

  const handleUnlinkNode = (nodeId: string) => {
    const nextTree = unlinkRelationNode(tree, nodeId);
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    setSelectedNodeId(nextTree.rootIds[0] ?? 'node-edu-1');
  };

  const handleApplyTagToSelectedNode = (tag: TantraYuktiTag) => {
    if (!selectedNode) return;
    const label = `${tag.sanskrit} (${tag.english})`;
    const nextNodes = { ...tree.nodes };
    nextNodes[selectedNode.id] = {
      ...selectedNode,
      relationTagId: tag.id,
      relationLabel: label,
    };

    const nextEdus =
      selectedNode.type === 'edu' && selectedNode.eduId
        ? tree.edus.map((e) =>
            e.id === selectedNode.eduId
              ? { ...e, vakyaTagId: tag.id, vakyaTagLabel: label }
              : e,
          )
        : tree.edus;

    commitTree({ ...tree, edus: nextEdus, nodes: nextNodes });
    setShowTagSelector(false);
  };

  const handleUpdateNuclearity = (nuc: NuclearityPattern) => {
    if (!selectedNode || selectedNode.type !== 'relation') return;
    const nextNodes = {
      ...tree.nodes,
      [selectedNode.id]: {
        ...selectedNode,
        nuclearity: nuc,
        leftRole: (nuc === 'S-N' ? 'S' : 'N') as 'N' | 'S',
        rightRole: (nuc === 'N-S' ? 'S' : 'N') as 'N' | 'S',
      },
    };
    commitTree({ ...tree, nodes: nextNodes });
  };

  const handleUpdateEduText = (eduId: string, newText: string) => {
    const nextEdus = tree.edus.map((e) =>
      e.id === eduId ? { ...e, text: newText } : e,
    );
    commitTree({ ...tree, edus: nextEdus });
  };

  const handleSplitSelectedEdu = () => {
    if (!selectedEdu) return;
    const words = selectedEdu.text.trim().split(/\s+/);
    if (words.length < 2) return;
    const mid = Math.ceil(words.length / 2);
    const firstPart = words.slice(0, mid).join(' ');
    const secondPart = words.slice(mid).join(' ');

    const newEdusInputs = tree.edus.flatMap((e) => {
      if (e.id !== selectedEdu.id) {
        return [
          {
            text: e.text,
            vakyaTagId: e.vakyaTagId,
            vakyaTagLabel: e.vakyaTagLabel,
            markersDetected: e.markersDetected,
            sourceSentenceId: e.sourceSentenceId,
            notes: e.notes,
          },
        ];
      }
      return [
        {
          text: firstPart,
          vakyaTagId: e.vakyaTagId,
          vakyaTagLabel: e.vakyaTagLabel,
          markersDetected: e.markersDetected,
          sourceSentenceId: e.sourceSentenceId,
          notes: e.notes,
        },
        {
          text: secondPart,
          vakyaTagLabel: 'Unassigned',
        },
      ];
    });

    const nextTree = createTreeFromEdus(newEdusInputs, tree.title);
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    setSelectedNodeId('node-edu-1');
  };

  const handleDeleteSelectedEdu = () => {
    if (!selectedEdu || tree.edus.length <= 1) return;
    const remaining = tree.edus
      .filter((e) => e.id !== selectedEdu.id)
      .map((e) => ({
        text: e.text,
        vakyaTagId: e.vakyaTagId,
        vakyaTagLabel: e.vakyaTagLabel,
        markersDetected: e.markersDetected,
        sourceSentenceId: e.sourceSentenceId,
        notes: e.notes,
      }));
    const nextTree = createTreeFromEdus(remaining, tree.title);
    commitTree(nextTree);
    setSelectedLinkRoots([]);
    setSelectedNodeId('node-edu-1');
  };

  const handleAddBlankEdu = () => {
    const nextInputs = [
      ...tree.edus.map((e) => ({
        text: e.text,
        vakyaTagId: e.vakyaTagId,
        vakyaTagLabel: e.vakyaTagLabel,
        markersDetected: e.markersDetected,
        sourceSentenceId: e.sourceSentenceId,
        notes: e.notes,
      })),
      { text: 'नवीनं वाक्यम् ।', vakyaTagLabel: 'Unassigned' },
    ];
    const nextTree = createTreeFromEdus(nextInputs, tree.title);
    commitTree(nextTree);
    setSelectedNodeId(`node-edu-${nextTree.edus.length}`);
  };

  const handleDownloadExport = (format: 'json' | 'ikml') => {
    const content =
      format === 'json'
        ? JSON.stringify(tree, null, 2)
        : exportTreeToIkml(tree);
    const blob = new Blob([content], {
      type: format === 'json' ? 'application/json' : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tantrayukti-rst.${format === 'json' ? 'json' : 'ikml.txt'}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyTaggedIkml = async () => {
    await navigator.clipboard.writeText(exportTreeToIkml(tree));
    setCopiedOutput(true);
    setTimeout(() => setCopiedOutput(false), 1500);
  };

  const spanText = selectedNode
    ? tree.edus
        .filter(
          (e) =>
            e.index >= selectedNode.spanStart && e.index <= selectedNode.spanEnd,
        )
        .map((e) => e.text)
        .join(' ')
    : '';

  const relationNodes = useMemo(
    () =>
      Object.values(tree.nodes)
        .filter((n) => n.type === 'relation')
        .sort((a, b) => a.spanStart - b.spanStart),
    [tree.nodes],
  );

  return (
    <div className="space-y-5">
      {/* Untagged Input & Discourse Control Panel */}
      <section className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="preset-select" className="text-xs font-medium text-slate-600">
              Sample Untagged Input:
            </label>
            <select
              id="preset-select"
              defaultValue=""
              onChange={(e) => {
                const found = PRESET_EXAMPLES.find((p) => p.id === e.target.value);
                if (found) handleLoadPreset(found);
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="" disabled>
                Choose an untagged Sanskrit passage...
              </option>
              {PRESET_EXAMPLES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.text"
              onChange={(e) => void handleUploadUntaggedFile(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <FileUp className="w-3.5 h-3.5" />
              Upload .txt
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={history.length === 0}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={() => handleDownloadExport('ikml')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export IKML
            </button>
            <button
              type="button"
              onClick={() => handleDownloadExport('json')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
        </div>

        <textarea
          rows={3}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder="Paste any untagged Sanskrit sentences here to produce TantraYukti tags and a Tantra-Parser discourse tree..."
          className="w-full px-3.5 py-2.5 text-base sanskrit-text bg-slate-50/70 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleAutoParseRst(false)}
              disabled={isParsing}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {isParsing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {isParsing ? 'Parsing & Tagging...' : 'Parse & Tag Discourse'}
            </button>

            <button
              type="button"
              onClick={handleSegmentLocally}
              disabled={isParsing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Scissors className="w-3.5 h-3.5" />
              Segment by Daṇḍa (।)
            </button>

            <button
              type="button"
              onClick={() => void handleAutoParseRst(true)}
              disabled={isParsing || tree.edus.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              Tag &amp; Link Current EDUs
            </button>

            <button
              type="button"
              onClick={handleAddBlankEdu}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add EDU
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              onOpenAssistant({
                text: inputText || tree.edus.map((e) => e.text).join(' '),
                activeTags: tree.edus
                  .map((e) => e.vakyaTagLabel)
                  .filter((l) => l && l !== 'Unassigned'),
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Translate Passage
          </button>
        </div>

        {parseError && (
          <div className="px-3.5 py-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md">
            {parseError}
          </div>
        )}
      </section>

      {/* Manual Span Linking Bar when unlinked roots exist */}
      {tree.rootIds.length > 1 && (
        <section className="bg-white border border-indigo-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-700">
            <span className="font-semibold text-indigo-800">Manual Tantra-Parser Linking:</span>{' '}
            Click the <Link2 className="w-3.5 h-3.5 inline mx-0.5 text-indigo-700" /> button on any two adjacent top-level spans below to connect them.
            {selectedLinkRoots.length === 2 && !canLinkSelected && (
              <span className="text-rose-700 font-medium ml-2">
                Selected spans must be adjacent in sentence order.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setTagSelectorTarget('link');
                setShowTagSelector(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-md cursor-pointer"
            >
              <Tag className="w-3.5 h-3.5 text-indigo-700" />
              {pendingLinkTag
                ? `${pendingLinkTag.sanskrit} (${pendingLinkTag.english})`
                : 'Choose Relation'}
            </button>

            <select
              value={pendingLinkNuclearity}
              onChange={(e) =>
                setPendingLinkNuclearity(e.target.value as NuclearityPattern)
              }
              className="px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="N-S">N-S (Left Nucleus)</option>
              <option value="S-N">S-N (Right Nucleus)</option>
              <option value="N-N">N-N (Multinuclear)</option>
            </select>

            <button
              type="button"
              disabled={!canLinkSelected}
              onClick={handleConfirmLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 disabled:opacity-40 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              Link Selected Spans
            </button>
          </div>
        </section>
      )}

      {/* Main Split: Tree Canvas + Tagged Output Table (left) and Inspector (right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5 min-w-0">
          <RstTreeCanvas
            tree={tree}
            selectedNodeId={selectedNodeId}
            selectedLinkRoots={selectedLinkRoots}
            onSelectNode={(id) => {
              setSelectedNodeId(id);
              setShowTagSelector(false);
            }}
            onToggleLinkRoot={handleToggleLinkRoot}
            onUnlinkNode={handleUnlinkNode}
          />

          {/* Structured Tagged Output Table */}
          <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-200 bg-slate-50/70">
              <div className="text-xs font-semibold text-slate-900">
                Tagged Discourse Output
                <span className="font-normal text-slate-500 ml-2 tabular-nums">
                  {tree.edus.length} EDUs · {relationNodes.length} Tantra-Parser relations
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleCopyTaggedIkml()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
              >
                {copiedOutput ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied IKML
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy Tagged IKML
                  </>
                )}
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {tree.edus.map((edu) => {
                const leafId = `node-edu-${edu.index}`;
                const leafNode = tree.nodes[leafId];
                const tagLabel =
                  leafNode?.relationLabel || edu.vakyaTagLabel || 'Unassigned';
                const isSelected = selectedNodeId === leafId;
                return (
                  <div
                    key={edu.id}
                    onClick={() => setSelectedNodeId(leafId)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedNodeId(leafId);
                      }
                    }}
                    className={`px-4 py-3 flex flex-col sm:flex-row sm:items-baseline justify-between gap-3 transition-colors cursor-pointer ${
                      isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="font-mono text-xs text-slate-500 mr-2 tabular-nums">
                        EDU {edu.index}
                      </span>
                      <span className="sanskrit-text text-sm text-slate-900">
                        {edu.text}
                      </span>
                    </div>
                    <div className="shrink-0 text-xs text-right">
                      <span className="font-semibold text-indigo-800">
                        {tagLabel}
                      </span>
                      {edu.markersDetected.length > 0 && (
                        <span className="text-slate-400 ml-2">
                          · {edu.markersDetected.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Inspector & Tag Editor Sidebar */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          {!selectedNode ? (
            <div className="py-8 text-center text-xs text-slate-500">
              Select any EDU or Tantra-Parser relation node in the tree to inspect or edit its tags.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    {selectedNode.type === 'edu'
                      ? `EDU ${selectedNode.spanStart} Inspector`
                      : `Relation Span [${selectedNode.spanStart}–${selectedNode.spanEnd}]`}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedNode.type === 'edu'
                      ? 'Elementary Discourse Unit (Vākya)'
                      : 'Tantra-Parser Relation Node'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onOpenAssistant({
                      text: spanText,
                      selectedEduText: spanText,
                      activeTags: selectedNode.relationLabel
                        ? [selectedNode.relationLabel]
                        : undefined,
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Translate Span
                </button>
              </div>

              {/* Span Text */}
              <div className="space-y-1.5">
                <span className="text-xs font-medium text-slate-600">
                  Sanskrit Span
                </span>
                {selectedEdu ? (
                  <textarea
                    rows={3}
                    value={selectedEdu.text}
                    onChange={(e) =>
                      handleUpdateEduText(selectedEdu.id, e.target.value)
                    }
                    className="w-full px-3 py-2 text-sm sanskrit-text bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                ) : (
                  <div className="p-3 text-sm sanskrit-text bg-slate-50 border border-slate-200 rounded-md text-slate-900">
                    {spanText}
                  </div>
                )}

                {selectedEdu && (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleSplitSelectedEdu}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded cursor-pointer"
                    >
                      <Scissors className="w-3 h-3" />
                      Split EDU
                    </button>
                    {tree.edus.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDeleteSelectedEdu}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove EDU
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Tag Selection */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-600">
                    TantraYukti Tag
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTagSelectorTarget('node');
                      setShowTagSelector((v) => !v);
                    }}
                    className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
                  >
                    {showTagSelector && tagSelectorTarget === 'node'
                      ? 'Hide Picker'
                      : 'Select / Add Tag'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setTagSelectorTarget('node');
                    setShowTagSelector(true);
                  }}
                  className="w-full text-left px-3 py-2.5 border border-slate-200 hover:border-indigo-400 rounded-md bg-slate-50/70 transition-colors cursor-pointer"
                >
                  <div className="text-sm font-semibold text-slate-900">
                    {selectedNode.relationLabel || 'Unassigned'}
                  </div>
                </button>
              </div>

              {showTagSelector && (
                <TagSelector
                  tags={tags}
                  selectedLabel={
                    tagSelectorTarget === 'link'
                      ? pendingLinkTag?.sanskrit
                      : selectedNode.relationLabel
                  }
                  onSelect={(tag) => {
                    if (tagSelectorTarget === 'link') {
                      setPendingLinkTagId(tag.id);
                      setPendingLinkNuclearity(tag.defaultNuclearity);
                      setShowTagSelector(false);
                    } else {
                      handleApplyTagToSelectedNode(tag);
                    }
                  }}
                  onAddTag={onAddTag}
                  onClose={() => setShowTagSelector(false)}
                  title={
                    tagSelectorTarget === 'link'
                      ? 'Select Relation Tag for Span Link'
                      : 'Select or Create TantraYukti Tag'
                  }
                />
              )}

              {/* Nuclearity Controls for Relation Nodes */}
              {selectedNode.type === 'relation' && (
                <div className="space-y-1.5">
                  <span className="text-xs font-medium text-slate-600">
                    Nuclearity
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['N-S', 'S-N', 'N-N'] as const).map((nuc) => (
                      <button
                        key={nuc}
                        type="button"
                        onClick={() => handleUpdateNuclearity(nuc)}
                        className={`px-2 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer ${
                          selectedNode.nuclearity === nuc
                            ? 'bg-indigo-700 text-white border-indigo-700'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {nuc}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Rationale / Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-600">
                  {selectedNode.type === 'edu'
                    ? 'Annotation Notes'
                    : 'Discourse Relation Rationale'}
                </label>
                <textarea
                  rows={2}
                  value={
                    selectedNode.type === 'edu'
                      ? selectedEdu?.notes ?? ''
                      : selectedNode.rationale ?? ''
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (selectedNode.type === 'edu' && selectedEdu) {
                      const nextEdus = tree.edus.map((edu) =>
                        edu.id === selectedEdu.id ? { ...edu, notes: val } : edu,
                      );
                      commitTree({ ...tree, edus: nextEdus });
                    } else {
                      const nextNodes = {
                        ...tree.nodes,
                        [selectedNode.id]: { ...selectedNode, rationale: val },
                      };
                      commitTree({ ...tree, nodes: nextNodes });
                    }
                  }}
                  placeholder="Add rationale or linguistic observation..."
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {/* Reference Card for Selected TantraYukti */}
              {selectedTagDetails && (
                <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                  <div className="flex items-baseline justify-between">
                    <span className="font-semibold text-slate-900">
                      {selectedTagDetails.number}. {selectedTagDetails.sanskrit}{' '}
                      <span className="font-normal text-slate-500">
                        ({selectedTagDetails.iast})
                      </span>
                    </span>
                  </div>
                  {selectedTagDetails.definitions[0] && (
                    <p className="sanskrit-text text-slate-700">
                      {selectedTagDetails.definitions[0]}
                    </p>
                  )}
                  {selectedTagDetails.concepts[0] && (
                    <p className="text-slate-600">{selectedTagDetails.concepts[0]}</p>
                  )}
                  {selectedTagDetails.markers.length > 0 && (
                    <p className="text-slate-500">
                      <span className="font-medium text-slate-700">Markers:</span>{' '}
                      {selectedTagDetails.markers.join(', ')}
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
