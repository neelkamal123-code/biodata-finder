import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Edit3,
  Save,
  Eye,
  EyeOff,
  Trash2,
  RefreshCw,
  ExternalLink,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { api } from '../api';
import type { AiCandidateSummary, BiodataRecord } from '../types';

interface AiSummarySectionProps {
  record: BiodataRecord;
  isAdmin: boolean;
  onUpdated: (record: BiodataRecord, toastMsg?: string) => void;
  onToast: (msg: string) => void;
}

function getUnifiedSummaryText(s: AiCandidateSummary | null | undefined): string {
  if (!s) return '';
  if (s.content && s.content.trim()) return s.content.trim();

  // Graceful fallback for any legacy multi-section summary stored earlier
  const parts: string[] = [];
  if (s.overview) parts.push(s.overview.trim());
  if (s.educationSummary) parts.push(`**Education**\n${s.educationSummary.trim()}`);
  if (s.experienceSummary) parts.push(`**Career & Experience**\n${s.experienceSummary.trim()}`);
  if (s.familySummary) parts.push(`**Family Background**\n${s.familySummary.trim()}`);
  return parts.join('\n\n');
}

export const AiSummarySection: React.FC<AiSummarySectionProps> = ({
  record,
  isAdmin,
  onUpdated,
  onToast,
}) => {
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');

  const summary = record.aiSummary || null;
  const unifiedText = getUnifiedSummaryText(summary);
  const hasSummary = Boolean(unifiedText);
  const visibleToFamily = Boolean(record.aiSummaryVisibleToFamily);
  const photoCount = record.photos?.length || 0;
  const [expanded, setExpanded] = useState<boolean>(hasSummary);

  useEffect(() => {
    setEditing(false);
    setError(null);
    setDraftText(getUnifiedSummaryText(record.aiSummary));
  }, [record.id, record.aiSummary]);

  useEffect(() => {
    setExpanded(Boolean(getUnifiedSummaryText(record.aiSummary)));
  }, [record.id]);

  // Family viewers ONLY see this section when Admin has generated it AND turned ON "Show to Family"
  if (!isAdmin) {
    if (!visibleToFamily || !hasSummary) return null;
    return (
      <section className="rounded-2xl border border-indigo-200/90 bg-gradient-to-b from-indigo-50/50 to-white overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={`w-full px-4 py-3 bg-indigo-50/70 hover:bg-indigo-100/60 transition-colors flex items-center justify-between gap-2 text-left cursor-pointer ${
            expanded ? 'border-b border-indigo-100' : ''
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
              Profile Overview
            </h3>
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 shrink-0">
            <span>{expanded ? 'Collapse' : 'Expand'}</span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-indigo-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-indigo-600" />
            )}
          </span>
        </button>
        {expanded && (
          <div className="p-4">
            <RichSummaryContent text={unifiedText} />
          </div>
        )}
      </section>
    );
  }

  const handleGenerate = async () => {
    if (generating) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await api.generateAiSummary(record.id);
      setEditing(false);
      setExpanded(true);
      onUpdated(
        res.record,
        res.imagesAnalyzed > 0
          ? `AI Summary ready (used biodata + ${res.imagesAnalyzed} image${res.imagesAnalyzed === 1 ? '' : 's'})`
          : 'AI Summary generated — review & toggle "Show to Family" when ready'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not generate AI summary';
      setError(msg);
      setExpanded(true);
      onToast(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleFamilyVisibility = async () => {
    if (!hasSummary || toggling) return;
    const next = !visibleToFamily;
    setToggling(true);
    setError(null);
    try {
      const res = await api.updateBiodata(record.id, { aiSummaryVisibleToFamily: next });
      onUpdated(
        res.record,
        next ? 'AI Summary is now visible to Family' : 'AI Summary hidden from Family (Admin only)'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update visibility');
    } finally {
      setToggling(false);
    }
  };

  const handleSaveEdit = async () => {
    if (saving) return;
    const trimmed = draftText.trim();
    if (!trimmed) {
      setError('Summary cannot be empty. Use Delete if you want to remove it.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const nextSummary: AiCandidateSummary = {
        content: trimmed,
        generatedAt: summary?.generatedAt || new Date().toISOString(),
        model: summary?.model,
      };
      const res = await api.updateBiodata(record.id, { aiSummary: nextSummary });
      setEditing(false);
      onUpdated(res.record, 'AI Summary updated');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save summary');
    } finally {
      setSaving(false);
    }
  };

  const handleClearSummary = async () => {
    if (saving) return;
    if (!window.confirm('Remove this AI summary from the profile?')) return;
    setSaving(true);
    try {
      const res = await api.updateBiodata(record.id, {
        aiSummary: null,
        aiSummaryVisibleToFamily: false,
      });
      setEditing(false);
      onUpdated(res.record, 'AI Summary removed');
    } finally {
      setSaving(false);
    }
  };

  const isBodyVisible = expanded || editing || Boolean(error);

  return (
    <section className="rounded-2xl border border-indigo-200 bg-white overflow-hidden shadow-2xs">
      {/* Header Bar */}
      <div
        className={`px-4 py-3 bg-indigo-50/70 flex items-center justify-between gap-2 flex-wrap ${
          isBodyVisible ? 'border-b border-indigo-100' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={isBodyVisible}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
        >
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
            AI Summary
          </span>
          {hasSummary && (
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                visibleToFamily
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-amber-50 text-amber-800 border-amber-200'
              }`}
            >
              {visibleToFamily ? (
                <>
                  <Eye className="w-3 h-3" /> Shown to Family
                </>
              ) : (
                <>
                  <EyeOff className="w-3 h-3" /> Admin Only
                </>
              )}
            </span>
          )}
          <span className="p-0.5 rounded-md text-indigo-600 group-hover:bg-indigo-100/80 transition-colors">
            {isBodyVisible ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {/* Admin Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {hasSummary && !editing && (
            <>
              <button
                type="button"
                onClick={handleToggleFamilyVisibility}
                disabled={toggling}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-60 ${
                  visibleToFamily
                    ? 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    : 'bg-emerald-600 border-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                {toggling ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : visibleToFamily ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                {visibleToFamily ? 'Hide from Family' : 'Show to Family'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setDraftText(unifiedText);
                  setExpanded(true);
                  setEditing(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>
            </>
          )}

          {!editing && (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 cursor-pointer shadow-2xs"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : hasSummary ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {generating
                ? photoCount > 0
                  ? `Reading Biodata & ${photoCount} Image${photoCount === 1 ? '' : 's'}...`
                  : 'Generating...'
                : hasSummary
                ? 'Regenerate'
                : 'Generate AI Summary'}
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {isBodyVisible && (
        <div className="p-4 space-y-3">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {!hasSummary ? (
            <div className="text-xs text-slate-600 leading-relaxed">
              Click <strong>Generate AI Summary</strong> to prepare one chronological overview
              (About him → Family Background) with full forms, dates, and clickable links for
              mentioned locations, universities, companies, and posts. You can edit it before
              turning on <strong>Show to Family</strong>.
            </div>
          ) : editing ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 flex-wrap">
                <span className="text-xs font-bold text-amber-900">Editing AI Summary</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleClearSummary}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    disabled={saving}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveEdit}
                    disabled={saving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save
                  </button>
                </div>
              </div>

              <textarea
                rows={12}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-800 leading-relaxed focus:outline-none focus:border-indigo-500"
              />
              <p className="text-[11px] text-slate-500">
                Formatting supported: <code className="bg-slate-100 px-1 rounded">**bold**</code>,
                bullet lines starting with <code className="bg-slate-100 px-1 rounded">• </code>, and
                clickable links{' '}
                <code className="bg-slate-100 px-1 rounded">[Label](https://...)</code>.
              </p>
            </div>
          ) : (
            <RichSummaryContent text={unifiedText} />
          )}
        </div>
      )}
    </section>
  );
};

/* ============================================================================
 * SAFE MARKDOWN-LITE RENDERER (Bold, Headings, Bullets, and Clickable HTTPS Links)
 * ========================================================================== */

function renderInlineTokens(line: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches [Link Label](https://...) (supporting balanced parens in URLs) OR **bold text**
  const tokenRegex =
    /\[([^\]]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    if (match[1] && match[2]) {
      const label = match[1];
      const href = match[2];
      nodes.push(
        <a
          key={`${keyPrefix}-link-${partIdx++}`}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-baseline gap-0.5 font-medium text-indigo-700 underline decoration-indigo-300 underline-offset-2 hover:text-indigo-900 hover:decoration-indigo-600 break-words"
        >
          <span>{label}</span>
          <ExternalLink className="w-3 h-3 inline shrink-0 translate-y-[1px] opacity-75" />
        </a>
      );
    } else if (match[3]) {
      const inner = match[3];
      nodes.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-slate-900">
          {depth < 2 && inner.includes('](')
            ? renderInlineTokens(inner, `${keyPrefix}-b-${partIdx}`, depth + 1)
            : inner}
        </strong>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

const RichSummaryContent: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (key: string) => {
    if (bulletBuffer.length === 0) return;
    elements.push(
      <ul key={key} className="space-y-1.5 pl-4 list-disc marker:text-indigo-400">
        {bulletBuffer.map((item, i) => (
          <li key={i} className="text-sm text-slate-800 leading-relaxed">
            {renderInlineTokens(item, `${key}-li-${i}`)}
          </li>
        ))}
      </ul>
    );
    bulletBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(`ul-${idx}`);
      return;
    }

    // Bullet item ("• ", "- ", "* ")
    const bulletMatch = line.match(/^(?:•|-|\*)\s+(.+)$/);
    if (bulletMatch) {
      bulletBuffer.push(bulletMatch[1]);
      return;
    }

    flushBullets(`ul-before-${idx}`);

    // Section heading line ("### Heading" or standalone "**About ...**" / "**Family Background**")
    const mdHeading = line.match(/^#{1,3}\s+(.+)$/);
    const standaloneBold = line.match(/^\*\*([^*]+)\*\*:?$/);
    if (mdHeading || standaloneBold) {
      const headingText = (mdHeading ? mdHeading[1] : standaloneBold![1]).replace(/\*\*/g, '').trim();
      elements.push(
        <h4
          key={`h-${idx}`}
          className={`text-xs font-bold uppercase tracking-wider text-indigo-800 ${
            elements.length > 0 ? 'pt-3 mt-1 border-t border-slate-100' : ''
          }`}
        >
          {headingText}
        </h4>
      );
      return;
    }

    elements.push(
      <p key={`p-${idx}`} className="text-sm text-slate-800 leading-relaxed">
        {renderInlineTokens(line, `p-${idx}`)}
      </p>
    );
  });

  flushBullets('ul-end');

  return <div className="space-y-2 break-words">{elements}</div>;
};
