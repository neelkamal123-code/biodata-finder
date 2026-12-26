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
  GraduationCap,
  Briefcase,
  Award,
  Layers,
  Clock,
  Plus,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../api';
import type {
  AiCandidateSummary,
  AiTimelineCategory,
  AiTimelineEntry,
  BiodataRecord,
  FamilyBiodata,
} from '../types';
import { findFlaggedGotras, splitTextByFlaggedGotras } from '../utils/gotraFlags';

interface AiSummarySectionProps {
  record: BiodataRecord;
  isAdmin: boolean;
  familyProfiles?: FamilyBiodata[];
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

function splitSummaryBeforeFamily(text: string): { beforeFamily: string; familySection: string } {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const familyIdx = lines.findIndex((raw) => {
    const trimmed = raw.trim();
    return /^(?:#{1,3}\s+|\*\*)Family\s+Background\b/i.test(trimmed);
  });

  if (familyIdx === -1) {
    return { beforeFamily: text.trim(), familySection: '' };
  }

  return {
    beforeFamily: lines.slice(0, familyIdx).join('\n').trim(),
    familySection: lines.slice(familyIdx).join('\n').trim(),
  };
}

function cloneTimeline(items: AiTimelineEntry[] | undefined): AiTimelineEntry[] {
  if (!Array.isArray(items)) return [];
  return items.map((item) => ({
    category: item.category || 'work',
    dateRange: item.dateRange || '',
    duration: item.duration || '',
    title: item.title || '',
    organization: item.organization || '',
    location: item.location || '',
    details: item.details || '',
    parallelWith: item.parallelWith || '',
  }));
}

export const AiSummarySection: React.FC<AiSummarySectionProps> = ({
  record,
  isAdmin,
  familyProfiles,
  onUpdated,
  onToast,
}) => {
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draftText, setDraftText] = useState('');
  const [draftTimeline, setDraftTimeline] = useState<AiTimelineEntry[]>([]);
  const [draftHighlightsText, setDraftHighlightsText] = useState('');

  const summary = record.aiSummary || null;
  const unifiedText = getUnifiedSummaryText(summary);
  const timeline = Array.isArray(summary?.timeline) ? summary.timeline : [];
  const timelineHighlights = Array.isArray(summary?.timelineHighlights)
    ? summary.timelineHighlights
    : [];
  const hasSummary = Boolean(unifiedText || timeline.length > 0);
  const visibleToFamily = Boolean(record.aiSummaryVisibleToFamily);
  const photoCount = record.photos?.length || 0;
  const [expanded, setExpanded] = useState<boolean>(hasSummary);

  useEffect(() => {
    setEditing(false);
    setError(null);
    setDraftText(getUnifiedSummaryText(record.aiSummary));
    setDraftTimeline(cloneTimeline(record.aiSummary?.timeline));
    setDraftHighlightsText((record.aiSummary?.timelineHighlights || []).join('\n'));
  }, [record.id, record.aiSummary]);

  useEffect(() => {
    setExpanded(
      Boolean(
        getUnifiedSummaryText(record.aiSummary) ||
          (record.aiSummary?.timeline && record.aiSummary.timeline.length > 0)
      )
    );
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
            <UnifiedSummaryDisplay
              text={unifiedText}
              timeline={timeline}
              timelineHighlights={timelineHighlights}
              familyProfiles={familyProfiles}
            />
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
    const cleanedTimeline: AiTimelineEntry[] = draftTimeline
      .map((item) => {
        const dateRange = (item.dateRange || '').trim();
        const duration = (item.duration || '').trim();
        const title = (item.title || '').trim();
        const organization = (item.organization || '').trim();
        const location = (item.location || '').trim();
        const details = (item.details || '').trim();
        const parallelWith = (item.parallelWith || '').trim();
        if (!title && !organization && !dateRange) return null;
        return {
          category: item.category || 'work',
          dateRange,
          ...(duration ? { duration } : {}),
          title: title || organization || (item.category === 'gap' ? 'Gap' : 'Milestone'),
          ...(organization ? { organization } : {}),
          ...(location ? { location } : {}),
          ...(details ? { details } : {}),
          ...(parallelWith ? { parallelWith } : {}),
        };
      })
      .filter((x): x is AiTimelineEntry => x !== null);

    const cleanedHighlights = draftHighlightsText
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.replace(/^(?:•|-|\*)\s+/, '').trim())
      .filter(Boolean);

    if (!trimmed && cleanedTimeline.length === 0) {
      setError('Summary cannot be empty. Use Delete if you want to remove it.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const nextSummary: AiCandidateSummary = {
        content: trimmed,
        ...(cleanedTimeline.length > 0 ? { timeline: cleanedTimeline } : {}),
        ...(cleanedHighlights.length > 0 ? { timelineHighlights: cleanedHighlights } : {}),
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

  const updateDraftTimelineItem = (idx: number, patch: Partial<AiTimelineEntry>) => {
    setDraftTimeline((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const moveDraftTimelineItem = (idx: number, dir: -1 | 1) => {
    setDraftTimeline((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const removeDraftTimelineItem = (idx: number) => {
    setDraftTimeline((prev) => prev.filter((_, i) => i !== idx));
  };

  const addDraftTimelineItem = () => {
    setDraftTimeline((prev) => [
      ...prev,
      {
        category: 'work',
        dateRange: '',
        duration: '',
        title: '',
        organization: '',
        location: '',
        details: '',
        parallelWith: '',
      },
    ]);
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
                  setDraftTimeline(cloneTimeline(summary?.timeline));
                  setDraftHighlightsText((summary?.timelineHighlights || []).join('\n'));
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
              Click <strong>Generate AI Summary</strong> to prepare a clean overview (About him →
              Education &amp; Career Timeline with exact dates, durations &amp; overlaps → Family
              Background) with full forms and clickable links. You can edit it before turning on{' '}
              <strong>Show to Family</strong>.
            </div>
          ) : editing ? (
            <div className="space-y-4">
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

              {/* Overview & Family Markdown */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  About &amp; Family Background
                </label>
                <textarea
                  rows={10}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm text-slate-800 leading-relaxed focus:outline-none focus:border-indigo-500"
                />
                <p className="text-[11px] text-slate-500">
                  Formatting supported:{' '}
                  <code className="bg-slate-100 px-1 rounded">**bold**</code>, bullet lines
                  starting with <code className="bg-slate-100 px-1 rounded">• </code>, and
                  clickable links{' '}
                  <code className="bg-slate-100 px-1 rounded">[Label](https://...)</code>. The
                  timeline below automatically appears right before{' '}
                  <code className="bg-slate-100 px-1 rounded">**Family Background**</code>.
                </p>
              </div>

              {/* Structured Timeline Editor */}
              <div className="space-y-2.5 pt-3 border-t border-slate-200">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-800">
                    Education &amp; Career Timeline ({draftTimeline.length})
                  </span>
                  <button
                    type="button"
                    onClick={addDraftTimelineItem}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Item
                  </button>
                </div>

                {draftTimeline.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">
                    No timeline entries yet. Click &ldquo;Add Item&rdquo; or use Regenerate.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {draftTimeline.map((item, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <select
                              value={item.category}
                              onChange={(e) =>
                                updateDraftTimelineItem(idx, {
                                  category: e.target.value as AiTimelineCategory,
                                })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-500"
                            >
                              <option value="education">Education</option>
                              <option value="work">Work</option>
                              <option value="exam">Exam</option>
                              <option value="gap">Gap</option>
                            </select>
                            <input
                              type="text"
                              placeholder="Dates (e.g. Aug 2022 – Jul 2023)"
                              value={item.dateRange}
                              onChange={(e) =>
                                updateDraftTimelineItem(idx, { dateRange: e.target.value })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 w-44 focus:outline-none focus:border-indigo-500"
                            />
                            <input
                              type="text"
                              placeholder="Duration (e.g. 2 yrs)"
                              value={item.duration || ''}
                              onChange={(e) =>
                                updateDraftTimelineItem(idx, { duration: e.target.value })
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs text-slate-800 w-24 focus:outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveDraftTimelineItem(idx, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"
                              title="Move up"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveDraftTimelineItem(idx, 1)}
                              disabled={idx === draftTimeline.length - 1}
                              className="p-1 rounded-md text-slate-500 hover:bg-white disabled:opacity-30 cursor-pointer"
                              title="Move down"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeDraftTimelineItem(idx)}
                              className="p-1 rounded-md text-rose-600 hover:bg-rose-50 cursor-pointer"
                              title="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <input
                            type="text"
                            placeholder="Title / Degree / Role"
                            value={item.title}
                            onChange={(e) =>
                              updateDraftTimelineItem(idx, { title: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                          />
                          <input
                            type="text"
                            placeholder="Organization / University (links ok)"
                            value={item.organization || ''}
                            onChange={(e) =>
                              updateDraftTimelineItem(idx, { organization: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                          />
                          <input
                            type="text"
                            placeholder="Location / Mode (e.g. Mumbai · Full-time)"
                            value={item.location || ''}
                            onChange={(e) =>
                              updateDraftTimelineItem(idx, { location: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                          />
                          <input
                            type="text"
                            placeholder="Parallel with (optional, e.g. CTG & PROGIST jobs)"
                            value={item.parallelWith || ''}
                            onChange={(e) =>
                              updateDraftTimelineItem(idx, { parallelWith: e.target.value })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                          />
                        </div>
                        <input
                          type="text"
                          placeholder="Extra details (optional, e.g. Promoted · 8.4 CGPA · Currently enrolled)"
                          value={item.details || ''}
                          onChange={(e) =>
                            updateDraftTimelineItem(idx, { details: e.target.value })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {/* Highlights textarea */}
                <div className="space-y-1 pt-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                    At-a-Glance Highlights (optional, one bullet per line)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. **Parallel / Overlapping:** M.A. Psychology (2021–2025) alongside CTG & PROGIST jobs."
                    value={draftHighlightsText}
                    onChange={(e) => setDraftHighlightsText(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 leading-relaxed focus:outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
            </div>
          ) : (
            <UnifiedSummaryDisplay
              text={unifiedText}
              timeline={timeline}
              timelineHighlights={timelineHighlights}
              familyProfiles={familyProfiles}
            />
          )}
        </div>
      )}
    </section>
  );
};

/* ============================================================================
 * UNIFIED SUMMARY DISPLAY: ABOUT -> EDUCATION & CAREER TIMELINE -> FAMILY
 * ========================================================================== */

const UnifiedSummaryDisplay: React.FC<{
  text: string;
  timeline: AiTimelineEntry[];
  timelineHighlights: string[];
  familyProfiles?: FamilyBiodata[];
}> = ({ text, timeline, timelineHighlights, familyProfiles }) => {
  if (timeline.length === 0) {
    return <RichSummaryContent text={text} familyProfiles={familyProfiles} />;
  }

  const { beforeFamily, familySection } = splitSummaryBeforeFamily(text);

  return (
    <div className="space-y-4 break-words">
      {beforeFamily && <RichSummaryContent text={beforeFamily} familyProfiles={familyProfiles} />}
      <EducationCareerTimeline
        items={timeline}
        highlights={timelineHighlights}
        hasPrecedingSection={Boolean(beforeFamily)}
      />
      {familySection && (
        <div className="pt-3 border-t border-slate-100">
          <RichSummaryContent text={familySection} familyProfiles={familyProfiles} />
        </div>
      )}
    </div>
  );
};

const CATEGORY_META: Record<
  Exclude<AiTimelineCategory, 'gap'>,
  { label: string; badgeClass: string; Icon: React.FC<{ className?: string }> }
> = {
  education: {
    label: 'Education',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200/90',
    Icon: GraduationCap,
  },
  work: {
    label: 'Work',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200/90',
    Icon: Briefcase,
  },
  exam: {
    label: 'Exam',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200/90',
    Icon: Award,
  },
};

const EducationCareerTimeline: React.FC<{
  items: AiTimelineEntry[];
  highlights: string[];
  hasPrecedingSection: boolean;
}> = ({ items, highlights, hasPrecedingSection }) => {
  return (
    <div className={hasPrecedingSection ? 'pt-3 border-t border-slate-100 space-y-2.5' : 'space-y-2.5'}>
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-800">
          Education &amp; Career Timeline
        </h4>
        <span className="text-[11px] font-medium text-slate-500">Oldest → Newest</span>
      </div>

      <ul className="space-y-2">
        {items.map((item, idx) => {
          const dateBadge = [item.dateRange, item.duration].filter(Boolean).join(' · ');

          if (item.category === 'gap') {
            return (
              <li
                key={`tl-gap-${idx}`}
                className="rounded-xl border border-dashed border-slate-300 bg-slate-50/80 px-3 py-2 flex flex-wrap items-center justify-between gap-1.5"
              >
                <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 italic">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{renderInlineTokens(item.title, `tl-gap-t-${idx}`)}</span>
                  {item.details && (
                    <span className="text-slate-500 not-italic">
                      — {renderInlineTokens(item.details, `tl-gap-d-${idx}`)}
                    </span>
                  )}
                </span>
                {dateBadge && (
                  <span className="text-[11px] font-semibold tabular-nums text-slate-600 bg-white border border-slate-200 px-2 py-0.5 rounded-md">
                    {dateBadge}
                  </span>
                )}
              </li>
            );
          }

          const meta = CATEGORY_META[item.category] || CATEGORY_META.work;
          const CatIcon = meta.Icon;

          return (
            <li
              key={`tl-${idx}`}
              className="rounded-xl border border-slate-200/85 bg-white px-3 py-2.5 shadow-2xs space-y-1"
            >
              {/* Top Row: Category Badge + Exact Dates & Duration */}
              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}
                >
                  <CatIcon className="w-3 h-3 shrink-0" />
                  <span>{meta.label}</span>
                </span>
                {dateBadge && (
                  <span className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200/80">
                    {dateBadge}
                  </span>
                )}
              </div>

              {/* Title */}
              <div className="text-sm font-semibold text-slate-900 leading-snug pt-0.5">
                {renderInlineTokens(item.title, `tl-title-${idx}`)}
              </div>

              {/* Organization & Location */}
              {(item.organization || item.location) && (
                <div className="text-xs text-slate-600 leading-relaxed flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  {item.organization && (
                    <span className="font-medium text-slate-700">
                      {renderInlineTokens(item.organization, `tl-org-${idx}`)}
                    </span>
                  )}
                  {item.organization && item.location && (
                    <span className="text-slate-400">·</span>
                  )}
                  {item.location && (
                    <span>{renderInlineTokens(item.location, `tl-loc-${idx}`)}</span>
                  )}
                </div>
              )}

              {/* Extra Details */}
              {item.details && (
                <div className="text-xs text-slate-600 leading-relaxed">
                  {renderInlineTokens(item.details, `tl-det-${idx}`)}
                </div>
              )}

              {/* Parallel / Overlap Badge */}
              {item.parallelWith && (
                <div className="pt-0.5">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium bg-amber-50 text-amber-900 border border-amber-200/90">
                    <Layers className="w-3 h-3 text-amber-600 shrink-0" />
                    <span>
                      Parallel: {renderInlineTokens(item.parallelWith, `tl-par-${idx}`)}
                    </span>
                  </span>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {/* At-a-Glance Highlights (Overlaps & Gaps summary) */}
      {highlights.length > 0 && (
        <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 px-3 py-2.5 space-y-1">
          <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-800">
            At-a-Glance Highlights
          </div>
          <ul className="space-y-1 pl-4 list-disc marker:text-indigo-400">
            {highlights.map((h, i) => (
              <li key={`tl-hi-${i}`} className="text-xs text-slate-700 leading-relaxed">
                {renderInlineTokens(h, `tl-hi-t-${i}`)}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * SAFE MARKDOWN-LITE RENDERER (Bold, Headings, Bullets, and Clickable HTTPS Links)
 * ========================================================================== */

function renderPlainWithGotraHighlight(
  text: string,
  keyPrefix: string,
  highlightGotras: boolean,
  familyProfiles?: FamilyBiodata[]
): React.ReactNode {
  if (!highlightGotras || !text) return text;
  const segments = splitTextByFlaggedGotras(text, familyProfiles);
  if (!segments.some((s) => s.flagged)) return text;
  return segments.map((seg, idx) =>
    seg.flagged ? (
      <mark
        key={`${keyPrefix}-g-${idx}`}
        className="bg-red-600 text-white font-bold px-1.5 py-0.5 rounded-md mx-0.5 shadow-2xs"
        title={`Matches family gotra (${seg.canonical || seg.text})`}
      >
        {seg.text}
      </mark>
    ) : (
      <React.Fragment key={`${keyPrefix}-t-${idx}`}>{seg.text}</React.Fragment>
    )
  );
}

function renderInlineTokens(
  line: string,
  keyPrefix: string,
  depth = 0,
  highlightGotras = false,
  familyProfiles?: FamilyBiodata[]
): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches [Link Label](https://...) (supporting balanced parens in URLs) OR **bold text**
  const tokenRegex =
    /\[([^\]]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIdx = 0;

  while ((match = tokenRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(
        renderPlainWithGotraHighlight(
          line.slice(lastIndex, match.index),
          `${keyPrefix}-pre-${partIdx++}`,
          highlightGotras,
          familyProfiles
        )
      );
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
          <span>
            {renderPlainWithGotraHighlight(
              label,
              `${keyPrefix}-ll-${partIdx}`,
              highlightGotras,
              familyProfiles
            )}
          </span>
          <ExternalLink className="w-3 h-3 inline shrink-0 translate-y-[1px] opacity-75" />
        </a>
      );
    } else if (match[3]) {
      const inner = match[3];
      nodes.push(
        <strong key={`${keyPrefix}-b-${partIdx++}`} className="font-semibold text-slate-900">
          {depth < 2 && inner.includes('](')
            ? renderInlineTokens(
                inner,
                `${keyPrefix}-b-${partIdx}`,
                depth + 1,
                highlightGotras,
                familyProfiles
              )
            : renderPlainWithGotraHighlight(
                inner,
                `${keyPrefix}-bi-${partIdx}`,
                highlightGotras,
                familyProfiles
              )}
        </strong>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(
      renderPlainWithGotraHighlight(
        line.slice(lastIndex),
        `${keyPrefix}-tail-${partIdx++}`,
        highlightGotras,
        familyProfiles
      )
    );
  }

  return nodes;
}

const RichSummaryContent: React.FC<{ text: string; familyProfiles?: FamilyBiodata[] }> = ({
  text,
  familyProfiles,
}) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let bulletBuffer: string[] = [];

  const flushBullets = (key: string) => {
    if (bulletBuffer.length === 0) return;
    elements.push(
      <ul key={key} className="space-y-1.5 pl-4 list-disc marker:text-indigo-400">
        {bulletBuffer.map((item, i) => {
          const isGotraLine = /\bgotras?\b/i.test(item);
          const flagged = isGotraLine ? findFlaggedGotras(item, familyProfiles) : [];
          return (
            <li
              key={i}
              className={`text-sm leading-relaxed ${
                flagged.length > 0
                  ? 'text-red-950 bg-red-50/90 border border-red-300 rounded-lg px-2.5 py-1.5 -ml-2 list-none'
                  : 'text-slate-800'
              }`}
            >
              {flagged.length > 0 && (
                <span className="inline-flex items-center gap-1 mr-1.5 px-1.5 py-0.5 rounded-full bg-red-100 border border-red-300 text-[10px] font-bold uppercase tracking-wide text-red-800 align-middle">
                  <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />
                  Same Gotra
                </span>
              )}
              {renderInlineTokens(item, `${key}-li-${i}`, 0, isGotraLine, familyProfiles)}
            </li>
          );
        })}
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
      const headingText = (mdHeading ? mdHeading[1] : standaloneBold![1])
        .replace(/\[([^\]]+)\]\(https?:\/\/[^)]+\)/g, '$1')
        .replace(/\*\*/g, '')
        .trim();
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

    const isGotraLine = /\bgotras?\b/i.test(line);
    elements.push(
      <p key={`p-${idx}`} className="text-sm text-slate-800 leading-relaxed">
        {renderInlineTokens(line, `p-${idx}`, 0, isGotraLine, familyProfiles)}
      </p>
    );
  });

  flushBullets('ul-end');

  return <div className="space-y-2 break-words">{elements}</div>;
};
