import { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckSquare,
  Download,
  GitBranch,
  Plus,
  Search,
  Square,
  X,
} from 'lucide-react';
import type {
  CorpusMeta,
  CorpusSentence,
  TantraYuktiTag,
} from '../shared/types.ts';
import { TagSelector } from './TagSelector.tsx';

interface CorporaBrowserProps {
  tags: TantraYuktiTag[];
  onAddTag: (newTag: Omit<TantraYuktiTag, 'id' | 'number'>) => TantraYuktiTag;
  onLoadIntoRst: (sentences: CorpusSentence[], title: string) => void;
  onOpenAssistant: (payload: {
    text: string;
    activeTags?: string[];
    corpusContext?: string;
  }) => void;
}

const EDITS_STORAGE_KEY = 'tantrayukti_corpus_tag_edits_v1';

export function CorporaBrowser({
  tags,
  onAddTag,
  onLoadIntoRst,
  onOpenAssistant,
}: CorporaBrowserProps) {
  const [corpora, setCorpora] = useState<CorpusMeta[]>([]);
  const [activeCorpusId, setActiveCorpusId] = useState<string>('tarkasangraha');
  const [sentences, setSentences] = useState<CorpusSentence[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTagFilter, setSelectedTagFilter] = useState<string>('');
  const [onlySambandha, setOnlySambandha] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingSentenceId, setEditingSentenceId] = useState<string | null>(null);
  const [expandedSplits, setExpandedSplits] = useState<Record<string, boolean>>({});

  // Persistent local edits overlay: sentenceId -> custom tantrayuktiTags array
  const [tagEdits, setTagEdits] = useState<Record<string, string[]>>(() => {
    try {
      const saved = localStorage.getItem(EDITS_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as Record<string, string[]>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(EDITS_STORAGE_KEY, JSON.stringify(tagEdits));
    } catch {
      // Ignore storage quota errors
    }
  }, [tagEdits]);

  useEffect(() => {
    fetch('/api/corpora')
      .then((r) => r.json())
      .then((data: { corpora?: CorpusMeta[]; error?: string }) => {
        if (data.corpora) setCorpora(data.corpora);
      })
      .catch(() => {
        // Handled in sentence fetch
      });
  }, []);

  const fetchSentences = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        offset: String(offset),
        limit: String(limit),
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (selectedTagFilter) params.set('tag', selectedTagFilter);
      if (onlySambandha) params.set('hasSambandha', 'true');

      const res = await fetch(
        `/api/corpora/${encodeURIComponent(activeCorpusId)}/sentences?${params.toString()}`,
      );
      const data = (await res.json()) as {
        sentences?: CorpusSentence[];
        total?: number;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Failed to load corpus');
      setSentences(data.sentences ?? []);
      setTotal(data.total ?? 0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load corpus');
    } finally {
      setLoading(false);
    }
  }, [activeCorpusId, offset, searchQuery, selectedTagFilter, onlySambandha]);

  useEffect(() => {
    void fetchSentences();
  }, [fetchSentences]);

  const activeCorpus = corpora.find((c) => c.id === activeCorpusId);

  const getEffectiveTags = (sentence: CorpusSentence): string[] =>
    tagEdits[sentence.id] ?? sentence.tantrayuktiTags;

  const handleAddTagToSentence = (sentence: CorpusSentence, tag: TantraYuktiTag) => {
    const label = `${tag.sanskrit} ${tag.english}`;
    const existing = getEffectiveTags(sentence);
    if (!existing.includes(label)) {
      setTagEdits((prev) => ({
        ...prev,
        [sentence.id]: [...existing, label],
      }));
    }
    setEditingSentenceId(null);
  };

  const handleRemoveTagFromSentence = (sentence: CorpusSentence, tagLabel: string) => {
    const existing = getEffectiveTags(sentence);
    setTagEdits((prev) => ({
      ...prev,
      [sentence.id]: existing.filter((t) => t !== tagLabel),
    }));
  };

  const toggleSelectSentence = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleOpenSelectionInRst = () => {
    const chosen = sentences
      .filter((s) => selectedIds.includes(s.id))
      .map((s) => ({
        ...s,
        tantrayuktiTags: getEffectiveTags(s),
      }));
    if (chosen.length === 0) return;
    onLoadIntoRst(
      chosen,
      `${activeCorpus?.title || activeCorpusId} (${chosen.length} sentences)`,
    );
  };

  const handleParseWindowAround = async (sentence: CorpusSentence) => {
    try {
      const res = await fetch(
        `/api/corpora/${encodeURIComponent(activeCorpusId)}/sentences?aroundId=${encodeURIComponent(sentence.id)}`,
      );
      const data = (await res.json()) as { sentences?: CorpusSentence[] };
      const windowSentences = (data.sentences ?? [sentence]).map((s) => ({
        ...s,
        tantrayuktiTags: getEffectiveTags(s),
      }));
      onLoadIntoRst(
        windowSentences,
        `${activeCorpus?.title || activeCorpusId} · ${sentence.id}`,
      );
    } catch {
      onLoadIntoRst([sentence], sentence.id);
    }
  };

  const handleExportModifiedJson = () => {
    const editedRecords = Object.entries(tagEdits).map(([sentenceId, updatedTags]) => ({
      sentenceId,
      tantrayuktiTags: updatedTags,
    }));
    const blob = new Blob([JSON.stringify(editedRecords, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeCorpusId}-tag-edits.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Corpus Selector Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {corpora.map((c) => {
          const isActive = c.id === activeCorpusId;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setActiveCorpusId(c.id);
                setOffset(0);
                setSelectedTagFilter('');
                setSelectedIds([]);
              }}
              className={`text-left p-4 rounded-lg border transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white border-indigo-600 ring-2 ring-indigo-100'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-sm font-semibold text-slate-900">
                  {c.title}
                </span>
                <span className="text-xs text-slate-500 sanskrit-text">
                  {c.sanskritTitle}
                </span>
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-slate-500 tabular-nums">
                <span>{c.sentenceCount.toLocaleString()} sentences</span>
                <span aria-hidden="true">·</span>
                <span>{c.taggedSentenceCount.toLocaleString()} tagged</span>
                <span aria-hidden="true">·</span>
                <span>{c.relationCount.toLocaleString()} sambandha links</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Split: Left Tag Filter Rail + Right Sentence Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Tag Filter Rail */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-lg p-4 space-y-4">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setOffset(0);
              }}
              placeholder="Search Sanskrit or ID..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={onlySambandha}
              onChange={(e) => {
                setOnlySambandha(e.target.checked);
                setOffset(0);
              }}
              className="rounded border-slate-300 text-indigo-700 focus:ring-indigo-500"
            />
            Only sentences with Sambandha links
          </label>

          {activeCorpus && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800">
                  Filter by Vākya Tag
                </span>
                {selectedTagFilter && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTagFilter('');
                      setOffset(0);
                    }}
                    className="text-indigo-700 hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="max-h-[380px] overflow-y-auto divide-y divide-slate-100 border border-slate-100 rounded-md">
                {activeCorpus.vakyaTagCounts.map((item) => {
                  const isActive = selectedTagFilter === item.tag;
                  return (
                    <button
                      key={item.tag}
                      type="button"
                      onClick={() => {
                        setSelectedTagFilter(isActive ? '' : item.tag);
                        setOffset(0);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-900 font-semibold'
                          : 'text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <span className="truncate">{item.tag}</span>
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                        {item.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* Sentences Workspace */}
        <div className="lg:col-span-9 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-slate-200 bg-slate-50/70">
            <div className="text-xs text-slate-600 tabular-nums">
              Showing{' '}
              <span className="font-semibold text-slate-900">
                {total === 0 ? 0 : offset + 1}–{Math.min(offset + limit, total)}
              </span>{' '}
              of <span className="font-semibold text-slate-900">{total.toLocaleString()}</span>{' '}
              sentences
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenSelectionInRst}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GitBranch className="w-3.5 h-3.5" />
                  Open {selectedIds.length} Selected in RST Parser
                </button>
              )}

              {Object.keys(tagEdits).length > 0 && (
                <button
                  type="button"
                  onClick={handleExportModifiedJson}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Tag Edits ({Object.keys(tagEdits).length})
                </button>
              )}
            </div>
          </div>

          {error && (
            <div className="p-4 text-xs text-rose-700 bg-rose-50 border-b border-rose-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-16 bg-slate-100 rounded animate-pulse" />
              ))}
            </div>
          ) : sentences.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No corpus sentences match the current filter.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {sentences.map((s) => {
                const isSelected = selectedIds.includes(s.id);
                const effectiveTags = getEffectiveTags(s);
                const isEditing = editingSentenceId === s.id;
                const showSplit = expandedSplits[s.id];

                return (
                  <div
                    key={s.id}
                    className={`p-4 transition-colors ${
                      isSelected ? 'bg-indigo-50/40' : 'hover:bg-slate-50/60'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => toggleSelectSentence(s.id)}
                        aria-label={`Select sentence ${s.id}`}
                        className="mt-1 text-slate-400 hover:text-indigo-700 cursor-pointer shrink-0"
                      >
                        {isSelected ? (
                          <CheckSquare className="w-4 h-4 text-indigo-700" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </button>

                      <div className="flex-1 min-w-0 space-y-2">
                        {/* Metadata row - zero pill enclosures */}
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-slate-700 tabular-nums">
                              #{s.index} · {s.relId}
                            </span>
                            {s.mimamsaTags.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Mīmāṃsā: {s.mimamsaTags.join(', ')}</span>
                              </>
                            )}
                            {s.treatiseTag && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{s.treatiseTag}</span>
                              </>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {s.split && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSplits((prev) => ({
                                    ...prev,
                                    [s.id]: !prev[s.id],
                                  }))
                                }
                                className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
                              >
                                {showSplit ? 'Hide Padaccheda' : 'Padaccheda'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleParseWindowAround(s)}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-indigo-700 hover:bg-indigo-50 rounded cursor-pointer whitespace-nowrap"
                            >
                              <GitBranch className="w-3.5 h-3.5" />
                              Parse Window in RST
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onOpenAssistant({
                                  text: s.text,
                                  activeTags: effectiveTags,
                                  corpusContext: `${activeCorpus?.title || activeCorpusId} (${s.id})`,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 rounded cursor-pointer whitespace-nowrap"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              Translate
                            </button>
                          </div>
                        </div>

                        {/* Sanskrit Text */}
                        <p className="sanskrit-text text-base text-slate-900">
                          {s.text}
                        </p>

                        {showSplit && s.split && (
                          <p className="text-xs text-slate-600 bg-slate-50 px-3 py-1.5 rounded border border-slate-100">
                            Split: {s.split}
                          </p>
                        )}

                        {/* Editable TantraYukti Tags Row */}
                        <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs">
                          <span className="text-slate-500">TantraYukti:</span>
                          {effectiveTags.length === 0 ? (
                            <span className="text-slate-400 italic">None</span>
                          ) : (
                            effectiveTags.map((tagLabel) => (
                              <span
                                key={tagLabel}
                                className="inline-flex items-center gap-1 font-medium text-indigo-800 bg-indigo-50/80 px-2 py-0.5 rounded"
                              >
                                {tagLabel}
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveTagFromSentence(s, tagLabel)
                                  }
                                  aria-label={`Remove ${tagLabel}`}
                                  className="text-indigo-500 hover:text-rose-600 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </span>
                            ))
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingSentenceId(isEditing ? null : s.id)
                            }
                            className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            Add Tag
                          </button>
                        </div>

                        {isEditing && (
                          <div className="pt-2 max-w-md">
                            <TagSelector
                              tags={tags}
                              onSelect={(tag) => handleAddTagToSentence(s, tag)}
                              onAddTag={onAddTag}
                              onClose={() => setEditingSentenceId(null)}
                              title={`Add TantraYukti Tag to ${s.relId}`}
                            />
                          </div>
                        )}

                        {/* Sambandha Links */}
                        {s.sambandhaLinks.length > 0 && (
                          <div className="pt-1.5 space-y-1 text-xs text-slate-600">
                            {s.sambandhaLinks.map((smb) => (
                              <div
                                key={smb.id}
                                className="flex flex-wrap items-center gap-1.5 text-[12px]"
                              >
                                <span className="font-mono text-slate-500">
                                  [smb]
                                </span>
                                <span className="font-medium text-slate-800">
                                  {smb.tantrayuktiSambandha || smb.nyayaSambandha}
                                </span>
                                {(smb.srcPhrase || smb.targetPhrase) && (
                                  <span className="text-slate-500">
                                    · &ldquo;{smb.srcPhrase}&rdquo; → &ldquo;{smb.targetPhrase}&rdquo;
                                  </span>
                                )}
                                {smb.targetId && (
                                  <span className="font-mono text-[11px] text-slate-400">
                                    ({smb.targetId})
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {total > limit && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((o) => Math.max(0, o - limit))}
                className="px-3 py-1.5 font-medium bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Previous
              </button>
              <span className="text-slate-600 tabular-nums">
                Page {Math.floor(offset / limit) + 1} of{' '}
                {Math.ceil(total / limit)}
              </span>
              <button
                type="button"
                disabled={offset + limit >= total}
                onClick={() => setOffset((o) => o + limit)}
                className="px-3 py-1.5 font-medium bg-white border border-slate-200 rounded hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
