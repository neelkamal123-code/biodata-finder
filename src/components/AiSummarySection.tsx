import React, { useEffect, useState } from 'react';
import {
  Sparkles,
  Loader2,
  Edit3,
  Save,
  Eye,
  EyeOff,
  Plus,
  Trash2,
  RefreshCw,
  BookOpen,
  GraduationCap,
  Briefcase,
  Users,
  Image as ImageIcon,
  FileText,
} from 'lucide-react';
import { api } from '../api';
import type { AiAbbreviationItem, AiCandidateSummary, BiodataRecord } from '../types';

interface AiSummarySectionProps {
  record: BiodataRecord;
  isAdmin: boolean;
  onUpdated: (record: BiodataRecord, toastMsg?: string) => void;
  onToast: (msg: string) => void;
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
  const [draft, setDraft] = useState<AiCandidateSummary | null>(null);

  const summary = record.aiSummary || null;
  const visibleToFamily = Boolean(record.aiSummaryVisibleToFamily);
  const photoCount = record.photos?.length || 0;

  useEffect(() => {
    setEditing(false);
    setError(null);
    setDraft(record.aiSummary ? cloneSummary(record.aiSummary) : null);
  }, [record.id, record.aiSummary]);

  // Family viewers ONLY see this section if Admin has generated a summary AND turned ON "Show to Family"
  if (!isAdmin) {
    if (!visibleToFamily || !summary) return null;
    return (
      <section className="rounded-2xl border border-indigo-200/90 bg-gradient-to-b from-indigo-50/60 to-white overflow-hidden shadow-2xs">
        <div className="px-4 py-3 border-b border-indigo-100 bg-indigo-50/70 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-900">
            Profile Summary &amp; Decoded Terms
          </h3>
        </div>
        <div className="p-4">
          <OrderedSummaryContent summary={summary} />
        </div>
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
      onUpdated(
        res.record,
        res.imagesAnalyzed > 0
          ? `AI Summary ready (analyzed biodata + ${res.imagesAnalyzed} photo${res.imagesAnalyzed === 1 ? '' : 's'})`
          : 'AI Summary generated — review & toggle "Show to Family" when ready'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not generate AI summary';
      setError(msg);
      onToast(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleFamilyVisibility = async () => {
    if (!summary || toggling) return;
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
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    try {
      const cleaned: AiCandidateSummary = {
        ...draft,
        overview: draft.overview.trim(),
        educationSummary: draft.educationSummary.trim(),
        experienceSummary: draft.experienceSummary.trim(),
        familySummary: draft.familySummary.trim(),
        imageObservations: draft.imageObservations.trim(),
        abbreviations: draft.abbreviations
          .map((a) => ({
            short: a.short.trim(),
            fullForm: a.fullForm.trim(),
            context: a.context.trim(),
          }))
          .filter((a) => a.short && a.fullForm),
      };
      const res = await api.updateBiodata(record.id, { aiSummary: cleaned });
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

  const updateAbbrev = (idx: number, field: keyof AiAbbreviationItem, value: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const next = prev.abbreviations.map((item, i) =>
        i === idx ? { ...item, [field]: value } : item
      );
      return { ...prev, abbreviations: next };
    });
  };

  const addAbbrevRow = () => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            abbreviations: [...prev.abbreviations, { short: '', fullForm: '', context: '' }],
          }
        : prev
    );
  };

  const removeAbbrevRow = (idx: number) => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            abbreviations: prev.abbreviations.filter((_, i) => i !== idx),
          }
        : prev
    );
  };

  return (
    <section className="rounded-2xl border border-indigo-200 bg-white overflow-hidden shadow-2xs">
      {/* Header Bar */}
      <div className="px-4 py-3 border-b border-indigo-100 bg-indigo-50/70 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-900">
            AI Summary &amp; Abbreviations
          </span>
          {summary && (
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
        </div>

        {/* Admin Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {summary && !editing && (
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
                  setDraft(cloneSummary(summary));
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
              ) : summary ? (
                <RefreshCw className="w-3.5 h-3.5" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              {generating
                ? photoCount > 0
                  ? `Reading Biodata & ${photoCount} Photo${photoCount === 1 ? '' : 's'}...`
                  : 'Generating...'
                : summary
                ? 'Regenerate'
                : 'Generate AI Summary'}
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {!summary ? (
          <div className="text-xs text-slate-600 leading-relaxed">
            Click <strong>Generate AI Summary</strong> to read the entire biodata
            {photoCount > 0
              ? ` and all ${photoCount} uploaded photo${photoCount === 1 ? '' : 's'}`
              : ''}{' '}
            with Gemini AI. It will prepare an ordered summary (Education, Experience, Family,
            Image notes) and decode all abbreviations &amp; posts (like HFL, Sqn Ldr, SI, R&amp;D,
            NIT). You can edit it before turning on <strong>Show to Family</strong>.
          </div>
        ) : editing && draft ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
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

            <SummaryTextArea
              label="1. Overview"
              value={draft.overview}
              onChange={(v) => setDraft({ ...draft, overview: v })}
              rows={2}
            />
            <SummaryTextArea
              label="2. Education Summary"
              value={draft.educationSummary}
              onChange={(v) => setDraft({ ...draft, educationSummary: v })}
              rows={2}
            />
            <SummaryTextArea
              label="3. Career & Experience Summary"
              value={draft.experienceSummary}
              onChange={(v) => setDraft({ ...draft, experienceSummary: v })}
              rows={2}
            />
            <SummaryTextArea
              label="4. Family & Background Summary"
              value={draft.familySummary}
              onChange={(v) => setDraft({ ...draft, familySummary: v })}
              rows={2}
            />
            <SummaryTextArea
              label="5. Notes from Uploaded Images (optional)"
              value={draft.imageObservations}
              onChange={(v) => setDraft({ ...draft, imageObservations: v })}
              rows={2}
            />

            {/* Editable Abbreviations Table */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700">
                  6. Decoded Abbreviations &amp; Posts
                </label>
                <button
                  type="button"
                  onClick={addAbbrevRow}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Term
                </button>
              </div>

              <div className="space-y-2">
                {draft.abbreviations.map((ab, idx) => (
                  <div
                    key={idx}
                    className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2"
                  >
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={ab.short}
                        onChange={(e) => updateAbbrev(idx, 'short', e.target.value)}
                        placeholder="Short (e.g. HFL)"
                        className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900"
                      />
                      <input
                        type="text"
                        value={ab.fullForm}
                        onChange={(e) => updateAbbrev(idx, 'fullForm', e.target.value)}
                        placeholder="Full form"
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                      />
                      <button
                        type="button"
                        onClick={() => removeAbbrevRow(idx)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer"
                        aria-label="Remove abbreviation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ab.context}
                      onChange={(e) => updateAbbrev(idx, 'context', e.target.value)}
                      placeholder="Plain-English explanation for family"
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-700"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <OrderedSummaryContent summary={summary} />
        )}
      </div>
    </section>
  );
};

function cloneSummary(s: AiCandidateSummary): AiCandidateSummary {
  return {
    ...s,
    abbreviations: (s.abbreviations || []).map((a) => ({ ...a })),
  };
}

const SummaryTextArea: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
  rows?: number;
}> = ({ label, value, onChange, rows = 2 }) => (
  <div>
    <label className="block text-xs font-semibold text-slate-600 mb-1">{label}</label>
    <textarea
      rows={rows}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
    />
  </div>
);

const OrderedSummaryContent: React.FC<{ summary: AiCandidateSummary }> = ({ summary }) => (
  <div className="space-y-3 text-sm text-slate-800">
    {summary.overview && (
      <div className="rounded-xl bg-indigo-50/50 border border-indigo-100 p-3 space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 flex items-center gap-1.5">
          <FileText className="w-3.5 h-3.5" /> 1. Overview
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">{summary.overview}</p>
      </div>
    )}

    {summary.educationSummary && (
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <GraduationCap className="w-3.5 h-3.5 text-indigo-600" /> 2. Education
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {summary.educationSummary}
        </p>
      </div>
    )}

    {summary.experienceSummary && (
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Briefcase className="w-3.5 h-3.5 text-indigo-600" /> 3. Career &amp; Experience
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {summary.experienceSummary}
        </p>
      </div>
    )}

    {summary.familySummary && (
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-indigo-600" /> 4. Family &amp; Background
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {summary.familySummary}
        </p>
      </div>
    )}

    {summary.imageObservations && (
      <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 space-y-1">
        <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <ImageIcon className="w-3.5 h-3.5 text-indigo-600" /> 5. From Uploaded Images
        </div>
        <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
          {summary.imageObservations}
        </p>
      </div>
    )}

    {summary.abbreviations && summary.abbreviations.length > 0 && (
      <div className="rounded-xl bg-amber-50/60 border border-amber-200/80 p-3 space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-900 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 text-amber-700" /> Abbreviations &amp; Posts Explained
        </div>
        <div className="space-y-2">
          {summary.abbreviations.map((ab, idx) => (
            <div
              key={idx}
              className="rounded-lg bg-white/90 border border-amber-200/60 px-3 py-2 text-xs space-y-0.5"
            >
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="font-bold text-indigo-800 bg-indigo-50 px-1.5 py-0.5 rounded">
                  {ab.short}
                </span>
                <span className="font-semibold text-slate-900">{ab.fullForm}</span>
              </div>
              {ab.context && <p className="text-slate-600 leading-snug">{ab.context}</p>}
            </div>
          ))}
        </div>
      </div>
    )}
  </div>
);
