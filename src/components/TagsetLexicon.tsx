import { useMemo, useState } from 'react';
import { Download, Edit3, Plus, RotateCcw, Save, Search } from 'lucide-react';
import type { NuclearityPattern, TantraYuktiTag } from '../shared/types.ts';

interface TagsetLexiconProps {
  tags: TantraYuktiTag[];
  onUpdateTag: (updated: TantraYuktiTag) => void;
  onAddTag: (newTag: Omit<TantraYuktiTag, 'id' | 'number'>) => TantraYuktiTag;
  onResetTags: () => void;
}

export function TagsetLexicon({
  tags,
  onUpdateTag,
  onAddTag,
  onResetTags,
}: TagsetLexiconProps) {
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string>(tags[0]?.id ?? 'ty-1');
  const [isEditing, setIsEditing] = useState(false);
  const [isCreating, setIsCreating] = useState(false);

  const [draftSanskrit, setDraftSanskrit] = useState('');
  const [draftIast, setDraftIast] = useState('');
  const [draftEnglish, setDraftEnglish] = useState('');
  const [draftNuclearity, setDraftNuclearity] =
    useState<NuclearityPattern>('N-S');
  const [draftMarkers, setDraftMarkers] = useState('');
  const [draftDefinitions, setDraftDefinitions] = useState('');
  const [draftConcepts, setDraftConcepts] = useState('');

  const filteredTags = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tags;
    return tags.filter(
      (t) =>
        t.sanskrit.toLowerCase().includes(q) ||
        t.iast.toLowerCase().includes(q) ||
        t.english.toLowerCase().includes(q) ||
        t.markers.some((m) => m.toLowerCase().includes(q)) ||
        String(t.number) === q,
    );
  }, [tags, query]);

  const selectedTag =
    tags.find((t) => t.id === selectedId) ?? filteredTags[0] ?? tags[0];

  const startEdit = (tag: TantraYuktiTag) => {
    setIsCreating(false);
    setIsEditing(true);
    setDraftSanskrit(tag.sanskrit);
    setDraftIast(tag.iast);
    setDraftEnglish(tag.english);
    setDraftNuclearity(tag.defaultNuclearity);
    setDraftMarkers(tag.markers.join(', '));
    setDraftDefinitions(tag.definitions.join('\n'));
    setDraftConcepts(tag.concepts.join('\n'));
  };

  const startCreate = () => {
    setIsEditing(false);
    setIsCreating(true);
    setDraftSanskrit('');
    setDraftIast('');
    setDraftEnglish('');
    setDraftNuclearity('N-S');
    setDraftMarkers('');
    setDraftDefinitions('');
    setDraftConcepts('');
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const markers = draftMarkers
      .split(/[,،]/)
      .map((s) => s.trim())
      .filter(Boolean);
    const definitions = draftDefinitions
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const concepts = draftConcepts
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    if (isCreating) {
      const created = onAddTag({
        sanskrit: draftSanskrit.trim() || draftEnglish.trim(),
        iast: draftIast.trim() || draftSanskrit.trim(),
        english: draftEnglish.trim() || draftSanskrit.trim(),
        etymology: '',
        lexicon: [],
        definitions,
        concepts,
        markers,
        generalExamples: [],
        classicalExamples: [],
        defaultNuclearity: draftNuclearity,
        category: 'custom',
        isCustom: true,
      });
      setSelectedId(created.id);
      setIsCreating(false);
    } else if (isEditing && selectedTag) {
      onUpdateTag({
        ...selectedTag,
        sanskrit: draftSanskrit.trim() || selectedTag.sanskrit,
        iast: draftIast.trim() || selectedTag.iast,
        english: draftEnglish.trim() || selectedTag.english,
        defaultNuclearity: draftNuclearity,
        markers,
        definitions,
        concepts,
      });
      setIsEditing(false);
    }
  };

  const handleExportTags = () => {
    const blob = new Blob([JSON.stringify(tags, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'tantrayukti-tagset.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left Master Tag List */}
      <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-3.5 border-b border-slate-200 space-y-2.5 bg-slate-50/70">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900">
              Tagset Registry ({tags.length})
            </span>
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Tag
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by Sanskrit, IAST, English, marker..."
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        <div className="max-h-[620px] overflow-y-auto divide-y divide-slate-100">
          {filteredTags.map((tag) => {
            const isActive = !isCreating && selectedTag?.id === tag.id;
            return (
              <button
                key={tag.id}
                type="button"
                onClick={() => {
                  setSelectedId(tag.id);
                  setIsCreating(false);
                  setIsEditing(false);
                }}
                className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer ${
                  isActive ? 'bg-indigo-50' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                      {String(tag.number).padStart(2, '0')}
                    </span>
                    {tag.sanskrit}
                  </span>
                  <span className="font-mono text-[11px] text-slate-500">
                    {tag.defaultNuclearity}
                  </span>
                </div>
                <div className="text-xs text-slate-600 mt-0.5 truncate">
                  {tag.iast} · {tag.english}
                </div>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Right Detail / Editor View */}
      <section className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-6">
        {isCreating || isEditing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                {isCreating
                  ? 'Create Custom Discourse Tag'
                  : `Edit Tag: ${selectedTag?.sanskrit}`}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setIsCreating(false);
                  setIsEditing(false);
                }}
                className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Sanskrit Name
                </label>
                <input
                  type="text"
                  value={draftSanskrit}
                  onChange={(e) => setDraftSanskrit(e.target.value)}
                  required
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  IAST Transliteration
                </label>
                <input
                  type="text"
                  value={draftIast}
                  onChange={(e) => setDraftIast(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Default RST Nuclearity
                </label>
                <select
                  value={draftNuclearity}
                  onChange={(e) =>
                    setDraftNuclearity(e.target.value as NuclearityPattern)
                  }
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="N-S">N-S (Nucleus → Satellite)</option>
                  <option value="S-N">S-N (Satellite → Nucleus)</option>
                  <option value="N-N">N-N (Multinuclear)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                English Title / Gloss
              </label>
              <input
                type="text"
                value={draftEnglish}
                onChange={(e) => setDraftEnglish(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Discourse Markers (comma-separated)
              </label>
              <input
                type="text"
                value={draftMarkers}
                onChange={(e) => setDraftMarkers(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Traditional Definitions (one per line)
              </label>
              <textarea
                rows={3}
                value={draftDefinitions}
                onChange={(e) => setDraftDefinitions(e.target.value)}
                className="w-full px-3 py-2 text-sm sanskrit-text border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Concept / Discourse Role (one per line)
              </label>
              <textarea
                rows={3}
                value={draftConcepts}
                onChange={(e) => setDraftConcepts(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded-md transition-colors cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save Tag
              </button>
            </div>
          </form>
        ) : selectedTag ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
              <div>
                <div className="text-xs text-slate-500 tabular-nums mb-1">
                  Entry {selectedTag.number} · {selectedTag.iast} · Default{' '}
                  {selectedTag.defaultNuclearity}
                </div>
                <h2 className="text-2xl font-bold text-slate-900">
                  {selectedTag.sanskrit}{' '}
                  <span className="font-normal text-lg text-slate-600">
                    ({selectedTag.english})
                  </span>
                </h2>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(selectedTag)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Tag
                </button>
                <button
                  type="button"
                  onClick={handleExportTags}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  onClick={onResetTags}
                  title="Restore original uploaded TantraYukti definitions"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset
                </button>
              </div>
            </div>

            {selectedTag.etymology && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-slate-700">Etymology</h3>
                <p className="text-sm sanskrit-text text-slate-800">
                  {selectedTag.etymology}
                </p>
              </div>
            )}

            {selectedTag.definitions.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-700">
                  Classical Definitions
                </h3>
                <ul className="space-y-1.5 list-disc list-inside text-sm sanskrit-text text-slate-800">
                  {selectedTag.definitions.map((d, i) => (
                    <li key={i}>{d}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedTag.concepts.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-700">
                  Discourse Function &amp; Concept
                </h3>
                <ul className="space-y-1 list-disc list-inside text-sm text-slate-700">
                  {selectedTag.concepts.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedTag.markers.length > 0 && (
              <div className="space-y-1">
                <h3 className="text-xs font-semibold text-slate-700">
                  Discourse Markers
                </h3>
                <p className="text-sm sanskrit-text text-indigo-800">
                  {selectedTag.markers.join(' · ')}
                </p>
              </div>
            )}

            {selectedTag.lexicon.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-semibold text-slate-700">
                  Lexicon Notes
                </h3>
                <ul className="space-y-1 text-sm text-slate-700">
                  {selectedTag.lexicon.map((l, i) => (
                    <li key={i}>{l}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedTag.generalExamples.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-700">
                  General Examples
                </h3>
                <ul className="space-y-1.5 list-decimal list-inside text-sm sanskrit-text text-slate-800">
                  {selectedTag.generalExamples.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              </div>
            )}

            {selectedTag.classicalExamples.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <h3 className="text-xs font-semibold text-slate-700">
                  Classical Śāstra Examples
                </h3>
                <ul className="space-y-2 list-decimal list-inside text-sm sanskrit-text text-slate-800">
                  {selectedTag.classicalExamples.map((ex, i) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </section>
    </div>
  );
}
