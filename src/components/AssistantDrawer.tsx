import { useEffect, useState } from 'react';
import { BookOpen, Copy, Check, Send, X, Loader2 } from 'lucide-react';
import type { AssistantMode } from '../shared/types.ts';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: AssistantMode;
  promptLabel: string;
  content: string;
}

interface AssistantDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  initialText: string;
  selectedEduText?: string;
  activeTags?: string[];
  corpusContext?: string;
}

const MODE_OPTIONS: Array<{ id: AssistantMode; label: string; hint: string }> = [
  { id: 'translate', label: 'Translate', hint: 'Padaccheda, gloss & English translation' },
  { id: 'grammar', label: 'Sandhi & Anvaya', hint: 'Compound split & syntactic prose order' },
  { id: 'tantrayukti', label: 'Explain TantraYukti', hint: 'Discourse devices & Tantra-Parser structure' },
  { id: 'qa', label: 'Ask Question', hint: 'Free-form Sanskrit & Śāstra Q&A' },
];

export function AssistantDrawer({
  isOpen,
  onClose,
  initialText,
  selectedEduText,
  activeTags,
  corpusContext,
}: AssistantDrawerProps) {
  const [text, setText] = useState(initialText);
  const [mode, setMode] = useState<AssistantMode>('translate');
  const [question, setQuestion] = useState('');
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && initialText) {
      setText(initialText);
    }
  }, [isOpen, initialText]);

  if (!isOpen) return null;

  const runAssistant = async (overrideMode?: AssistantMode, overrideQuestion?: string) => {
    const activeMode = overrideMode ?? mode;
    const activeQuestion = overrideQuestion ?? question;
    if (!text.trim()) {
      setError('Enter or select Sanskrit text before asking the assistant.');
      return;
    }

    setError(null);
    setLoading(true);

    const promptLabel =
      activeMode === 'qa' && activeQuestion.trim()
        ? activeQuestion.trim()
        : MODE_OPTIONS.find((m) => m.id === activeMode)?.label ?? 'Translate';

    try {
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          text: text.trim(),
          question: activeQuestion.trim() || undefined,
          selectedEduText: selectedEduText || undefined,
          activeTags,
          corpusContext,
        }),
      });
      const data = (await res.json()) as { answer?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `msg-${Date.now()}`,
          role: 'assistant',
          mode: activeMode,
          promptLabel,
          content: data.answer || 'No response generated.',
        },
      ]);
      if (activeMode === 'qa') setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (id: string, content: string) => {
    await navigator.clipboard.writeText(content);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1500);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[1px]">
      <aside
        aria-label="Sanskrit Translation and Discourse Assistant"
        className="w-full max-w-xl bg-white h-full border-l border-slate-200 shadow-2xl flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <BookOpen className="w-4 h-4 text-indigo-700 shrink-0" />
            <h2 className="text-base font-semibold text-slate-900 truncate">
              Sanskrit Assistant
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sanskrit Assistant"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Input & Mode Controls */}
        <div className="p-5 border-b border-slate-200 space-y-3 bg-slate-50/60">
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="assistant-sanskrit-input"
                className="text-xs font-medium text-slate-700"
              >
                Sanskrit Text
              </label>
              {activeTags && activeTags.length > 0 && (
                <span className="text-[11px] text-slate-500 truncate max-w-[260px]">
                  Tags: {activeTags.join(', ')}
                </span>
              )}
            </div>
            <textarea
              id="assistant-sanskrit-input"
              rows={3}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Paste any Sanskrit sentence or verse..."
              className="w-full px-3 py-2 text-sm sanskrit-text bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {MODE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setMode(opt.id);
                  if (opt.id !== 'qa') {
                    void runAssistant(opt.id);
                  }
                }}
                disabled={loading}
                title={opt.hint}
                className={`px-2.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap truncate ${
                  mode === opt.id
                    ? 'bg-indigo-700 text-white border-indigo-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAssistant('qa');
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about meaning, sandhi, pūrvapakṣa, or TantraYukti..."
              className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              Ask
            </button>
          </form>

          {error && (
            <div className="px-3 py-2 text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md">
              {error}
            </div>
          )}
        </div>

        {/* Response Stream */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {loading && (
            <div className="flex items-center gap-2 text-xs text-slate-600 py-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-700" />
              Analyzing Sanskrit passage...
            </div>
          )}

          {messages.length === 0 && !loading ? (
            <div className="py-12 text-center space-y-2">
              <p className="text-sm font-medium text-slate-700">
                Ready for translation, padaccheda, and TantraYukti analysis
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Click Translate, Sandhi &amp; Anvaya, or Explain TantraYukti above, or ask a specific question about the current passage.
              </p>
            </div>
          ) : (
            [...messages].reverse().map((msg) => (
              <div
                key={msg.id}
                className="border border-slate-200 rounded-lg bg-white overflow-hidden"
              >
                <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-slate-100 bg-slate-50/70">
                  <span className="text-xs font-semibold text-slate-800 truncate">
                    {msg.promptLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900 cursor-pointer shrink-0"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        Copy
                      </>
                    )}
                  </button>
                </div>
                <div className="p-4 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {msg.content}
                </div>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
