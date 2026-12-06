import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { NuclearityPattern, TantraYuktiTag } from '../shared/types.ts';

interface TagSelectorProps {
  tags: TantraYuktiTag[];
  selectedLabel?: string;
  onSelect: (tag: TantraYuktiTag) => void;
  onAddTag: (newTag: Omit<TantraYuktiTag, 'id' | 'number'>) => TantraYuktiTag;
  onClose?: () => void;
  title?: string;
}

export function TagSelector({
  tags,
  selectedLabel,
  onSelect,
  onAddTag,
  onClose,
  title = 'Select TantraYukti Tag',
}: TagSelectorProps) {
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'tantrayukti' | 'custom'>('all');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [sanskrit, setSanskrit] = useState('');
  const [iast, setIast] = useState('');
  const [english, setEnglish] = useState('');
  const [markersInput, setMarkersInput] = useState('');
  const [nuclearity, setNuclearity] = useState<NuclearityPattern>('N-S');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tags.filter((t) => {
      if (categoryFilter === 'custom' && !t.isCustom) return false;
      if (categoryFilter === 'tantrayukti' && t.category !== 'tantrayukti') return false;
      if (!q) return true;
      return (
        t.sanskrit.toLowerCase().includes(q) ||
        t.iast.toLowerCase().includes(q) ||
        t.english.toLowerCase().includes(q) ||
        t.markers.some((m) => m.toLowerCase().includes(q)) ||
        String(t.number) === q
      );
    });
  }, [tags, query, categoryFilter]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanskrit.trim() && !english.trim()) return;
    const created = onAddTag({
      sanskrit: sanskrit.trim() || english.trim(),
      iast: iast.trim() || sanskrit.trim() || english.trim(),
      english: english.trim() || sanskrit.trim(),
      etymology: '',
      lexicon: [],
      definitions: [],
      concepts: [],
      markers: markersInput
        .split(/[,،]/)
        .map((m) => m.trim())
        .filter(Boolean),
      generalExamples: [],
      classicalExamples: [],
      defaultNuclearity: nuclearity,
      category: 'custom',
      isCustom: true,
    });
    onSelect(created);
    setShowCreateForm(false);
    setSanskrit('');
    setIast('');
    setEnglish('');
    setMarkersInput('');
  };

  return (
    <div className="flex flex-col bg-white border border-slate-200 rounded-lg shadow-lg overflow-hidden max-h-[460px] w-full">
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 border-b border-slate-200 bg-slate-50">
        <span className="text-xs font-semibold text-slate-900 whitespace-nowrap truncate">
          {title}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showCreateForm ? 'Back to List' : 'New Tag'}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close tag selector"
              className="p-1 text-slate-400 hover:text-slate-700 rounded transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {showCreateForm ? (
        <form onSubmit={handleCreate} className="p-3.5 space-y-3 overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Sanskrit Label
            </label>
            <input
              type="text"
              value={sanskrit}
              onChange={(e) => setSanskrit(e.target.value)}
              placeholder="e.g. कारण-कार्य-भावः"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                IAST Transliteration
              </label>
              <input
                type="text"
                value={iast}
                onChange={(e) => setIast(e.target.value)}
                placeholder="kāraṇa-kārya"
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Default Nuclearity
              </label>
              <select
                value={nuclearity}
                onChange={(e) => setNuclearity(e.target.value as NuclearityPattern)}
                className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="N-S">N-S (Nucleus → Satellite)</option>
                <option value="S-N">S-N (Satellite → Nucleus)</option>
                <option value="N-N">N-N (Multinuclear)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              English Meaning
            </label>
            <input
              type="text"
              value={english}
              onChange={(e) => setEnglish(e.target.value)}
              placeholder="e.g. Cause–effect relation"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Discourse Markers (comma-separated)
            </label>
            <input
              type="text"
              value={markersInput}
              onChange={(e) => setMarkersInput(e.target.value)}
              placeholder="यतः, तस्मात्, अतः"
              className="w-full px-2.5 py-1.5 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-indigo-700 hover:bg-indigo-800 rounded transition-colors cursor-pointer"
            >
              Create & Apply Tag
            </button>
          </div>
        </form>
      ) : (
        <>
          <div className="p-2.5 border-b border-slate-100 space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search Sanskrit, IAST, English, or marker..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1 bg-slate-100 p-0.5 rounded">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`flex-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All ({tags.length})
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('tantrayukti')}
                className={`flex-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === 'tantrayukti'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Canonical (40)
              </button>
              <button
                type="button"
                onClick={() => setCategoryFilter('custom')}
                className={`flex-1 px-2 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  categoryFilter === 'custom'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Custom ({tags.filter((t) => t.isCustom).length})
              </button>
            </div>
          </div>

          <div className="overflow-y-auto divide-y divide-slate-100">
            {filtered.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-slate-500">
                No matching tags found. Click &ldquo;New Tag&rdquo; to add one.
              </div>
            ) : (
              filtered.map((tag) => {
                const isSelected =
                  selectedLabel &&
                  (selectedLabel.includes(tag.sanskrit) ||
                    selectedLabel === tag.english);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => onSelect(tag)}
                    className={`w-full text-left px-3.5 py-2 hover:bg-indigo-50/60 transition-colors cursor-pointer ${
                      isSelected ? 'bg-indigo-50' : ''
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900">
                        <span className="font-mono text-xs text-slate-400 mr-1.5 tabular-nums">
                          {String(tag.number).padStart(2, '0')}
                        </span>
                        {tag.sanskrit}
                        <span className="font-normal text-xs text-slate-500 ml-1.5">
                          {tag.iast}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-500 shrink-0">
                        {tag.defaultNuclearity}
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 truncate">
                      {tag.english}
                      {tag.markers.length > 0 && (
                        <span className="text-slate-400">
                          {' '}
                          · {tag.markers.slice(0, 4).join(', ')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
