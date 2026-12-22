import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Sparkles,
  FileText,
  CheckCircle2,
  Loader2,
  Layers,
  ImagePlus,
  Trash2,
} from 'lucide-react';
import { api, compressImageFile } from '../api';
import type { BiodataRecord, ForPerson, ParsedBiodataDraft, TrackingStatus } from '../types';
import { FOR_PERSON_OPTIONS, STATUS_OPTIONS } from './PlatformIcons';

interface AttachedMedia {
  id: string;
  name: string;
  isPdf: boolean;
  dataUrl: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsDataURL(file);
  });
}

interface AddBiodataModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (created: BiodataRecord[], autoSearch: boolean) => void;
}

const EXAMPLE_PLACEHOLDER = `Paste one or multiple biodatas here...

Example:
1.Name:- Dr. Pulkit Phogat
2.Gender:- Male
3.D.O.B.:- 27/12/1994
4.P.O.B.:- Rohtak
...

Tip: To paste multiple biodatas at once, separate them with --- on a new line (or paste numbered biodatas starting at 1. Name).`;

export const AddBiodataModal: React.FC<AddBiodataModalProps> = ({ open, onClose, onCreated }) => {
  const [rawText, setRawText] = useState('');
  const [attachments, setAttachments] = useState<AttachedMedia[]>([]);
  const [drafts, setDrafts] = useState<ParsedBiodataDraft[]>([]);
  const [parsing, setParsing] = useState(false);
  const [aiParsing, setAiParsing] = useState(false);
  const [aiUsed, setAiUsed] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [defaultStatus, setDefaultStatus] = useState<TrackingStatus>('New');
  const [defaultForPerson, setDefaultForPerson] = useState<ForPerson>('Both');
  const [autoSearch, setAutoSearch] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    if (!rawText.trim()) {
      if (attachments.length === 0) {
        setDrafts([]);
        setAiUsed(false);
      }
      return;
    }

    const timer = setTimeout(async () => {
      setParsing(true);
      setError(null);
      try {
        const res = await api.parseRawText(rawText, false);
        setDrafts(res.parsed);
        setAiUsed(false);
        if (typeof res.aiAvailable === 'boolean') {
          setAiAvailable(res.aiAvailable);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to parse text');
      } finally {
        setParsing(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [rawText, open]);

  const handleAiSmartParse = async (overrideAttachments?: AttachedMedia[]) => {
    const activeAttachments = overrideAttachments ?? attachments;
    if ((!rawText.trim() && activeAttachments.length === 0) || aiParsing) return;
    setAiParsing(true);
    setError(null);
    try {
      const res = await api.parseRawText(
        rawText,
        true,
        activeAttachments.map((a) => ({ dataUrl: a.dataUrl, name: a.name }))
      );
      setDrafts(res.parsed);
      setAiUsed(Boolean(res.aiUsed));
      setAiAvailable(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gemini AI parsing failed');
    } finally {
      setAiParsing(false);
    }
  };

  const handleMediaSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    const added: AttachedMedia[] = [];
    try {
      for (const file of files.slice(0, 6)) {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          if (file.size > 4.5 * 1024 * 1024) {
            setError(`"${file.name}" is larger than 4.5 MB. Please upload a smaller PDF or screenshots.`);
            continue;
          }
          const dataUrl = await readFileAsDataUrl(file);
          added.push({
            id: `${Date.now()}_${Math.random()}`,
            name: file.name,
            isPdf: true,
            dataUrl,
          });
        } else if (file.type.startsWith('image/')) {
          const dataUrl = await compressImageFile(file, 1600, 0.86);
          added.push({
            id: `${Date.now()}_${Math.random()}`,
            name: file.name,
            isPdf: false,
            dataUrl,
          });
        }
      }
      if (added.length > 0) {
        const nextList = [...attachments, ...added].slice(0, 6);
        setAttachments(nextList);
        // Automatically run Gemini Vision scan right after uploading biodata image(s)/PDF!
        await handleAiSmartParse(nextList);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read selected file(s)');
    } finally {
      if (mediaInputRef.current) mediaInputRef.current.value = '';
    }
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const updateDraftField = (index: number, key: keyof ParsedBiodataDraft, value: string) => {
    setDrafts((prev) =>
      prev.map((d, i) => (i === index ? { ...d, [key]: value } : d))
    );
  };

  const handleSave = async () => {
    if (drafts.length === 0) return;
    setSaving(true);
    setError(null);
    try {
      const payload = drafts.map((d) => ({
        ...d,
        status: defaultStatus,
        forPerson: defaultForPerson,
      }));
      const res = await api.createBiodatas(payload);
      setRawText('');
      setAttachments([]);
      setDrafts([]);
      onCreated(res.created, autoSearch);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save biodata');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs sm:p-4">
      <div className="bg-white w-full sm:max-w-5xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] sm:rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 flex items-center justify-between bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 truncate">Add Biodata</h2>
              <p className="text-xs text-slate-500 hidden sm:block">
                Paste raw text on the left — fields are parsed live on the right so you can review before saving.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body Split — single smooth scroll on mobile, 2-column split on desktop */}
        <div className="flex-1 overflow-y-auto overscroll-contain lg:overflow-hidden grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          {/* Left: Raw Paste + Biodata Image/PDF Upload */}
          <div className="p-4 sm:p-5 flex flex-col gap-3 lg:overflow-y-auto">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Raw Biodata Text or Image / PDF
              </label>
              {(rawText.trim() || attachments.length > 0) && (
                <button
                  onClick={() => {
                    setRawText('');
                    setAttachments([]);
                    setDrafts([]);
                    setAiUsed(false);
                  }}
                  className="text-xs text-slate-500 hover:text-rose-600 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Biodata Image / Screenshot / PDF Scanner */}
            <div className="rounded-xl border border-dashed border-indigo-300 bg-indigo-50/40 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="text-xs text-slate-700 font-medium">
                  Have a biodata screenshot, photo, or PDF?
                </div>
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={handleMediaSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => mediaInputRef.current?.click()}
                  disabled={aiParsing}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-indigo-200 text-indigo-700 text-xs font-semibold hover:bg-indigo-50 disabled:opacity-60 cursor-pointer shadow-2xs"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  Scan Image / PDF
                </button>
              </div>
              {attachments.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap pt-1">
                  {attachments.map((att) => (
                    <div
                      key={att.id}
                      className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 max-w-[180px]"
                    >
                      {att.isPdf ? (
                        <FileText className="w-4 h-4 text-rose-500 shrink-0" />
                      ) : (
                        <img
                          src={att.dataUrl}
                          alt={att.name}
                          className="w-5 h-5 rounded object-cover shrink-0"
                        />
                      )}
                      <span className="truncate">{att.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((x) => x.id !== att.id))
                        }
                        className="text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                        aria-label="Remove attachment"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <textarea
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              placeholder={EXAMPLE_PLACEHOLDER}
              className="flex-1 min-h-[180px] sm:min-h-[250px] w-full rounded-xl border border-slate-300 bg-slate-50/60 p-3.5 text-base sm:text-sm text-slate-800 font-mono leading-relaxed focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 resize-none"
            />
            <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center justify-between gap-3 pt-1">
              <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5 sm:gap-3">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs text-slate-500 shrink-0">For:</span>
                  <select
                    value={defaultForPerson}
                    onChange={(e) => setDefaultForPerson(e.target.value as ForPerson)}
                    className="w-full sm:w-auto text-base sm:text-xs font-medium rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    {FOR_PERSON_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p === 'Both' ? 'Shweta & Suchita' : p}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs text-slate-500 shrink-0">Status:</span>
                  <select
                    value={defaultStatus}
                    onChange={(e) => setDefaultStatus(e.target.value as TrackingStatus)}
                    className="w-full sm:w-auto text-base sm:text-xs font-medium rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
                  >
                    {STATUS_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSearch}
                  onChange={(e) => setAutoSearch(e.target.checked)}
                  className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Sparkles className="w-3.5 h-3.5 text-indigo-500" />
                Auto-search profiles after saving
              </label>
            </div>
          </div>

          {/* Right: Live Parsed Preview */}
          <div className="p-4 sm:p-5 flex flex-col gap-3 lg:overflow-y-auto bg-slate-50/40">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-indigo-500" />
                Parsed Preview {drafts.length > 0 && `(${drafts.length})`}
                {aiUsed && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 text-[10px] font-bold normal-case tracking-normal">
                    <Sparkles className="w-2.5 h-2.5" /> Gemini AI
                  </span>
                )}
              </span>

              <div className="flex items-center gap-2">
                {parsing && !aiParsing && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-indigo-600">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Parsing...
                  </span>
                )}
                {(rawText.trim() || attachments.length > 0) && (
                  <button
                    type="button"
                    onClick={() => handleAiSmartParse()}
                    disabled={aiParsing}
                    title={
                      aiAvailable === false
                        ? 'Add GEMINI_API_KEY in Netlify Environment Variables to activate'
                        : 'Use Gemini AI to cleanly extract messy text, images, or PDFs into all fields'
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 shadow-xs transition-all cursor-pointer"
                  >
                    {aiParsing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {aiParsing
                      ? attachments.length > 0
                        ? 'Scanning with AI...'
                        : 'AI Parsing...'
                      : attachments.length > 0
                      ? 'Scan & Parse (Gemini AI)'
                      : 'Smart Parse (Gemini AI)'}
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                {error}
              </div>
            )}

            {drafts.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-slate-400">
                <FileText className="w-10 h-10 mb-2 opacity-40" />
                <p className="text-sm font-medium text-slate-500">Waiting for biodata text</p>
                <p className="text-xs mt-1 max-w-xs">
                  Paste any WhatsApp / text biodata on the left. Messy numbering, colons, and multiple entries are handled automatically.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {drafts.map((draft, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <span className="text-xs font-semibold text-indigo-600">
                        Biodata #{idx + 1}
                      </span>
                      {draft.age !== null && (
                        <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium">
                          Age {draft.age}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      <PreviewInput
                        label="Name"
                        value={draft.name}
                        onChange={(v) => updateDraftField(idx, 'name', v)}
                      />
                      <PreviewInput
                        label="Gender"
                        value={draft.gender || 'Male'}
                        onChange={(v) => updateDraftField(idx, 'gender', v)}
                      />
                      <PreviewInput
                        label="DOB"
                        value={draft.dob}
                        onChange={(v) => updateDraftField(idx, 'dob', v)}
                      />
                      <PreviewInput
                        label="Height"
                        value={draft.height}
                        onChange={(v) => updateDraftField(idx, 'height', v)}
                      />
                      <PreviewInput
                        label="Place of Birth"
                        value={draft.pob}
                        onChange={(v) => updateDraftField(idx, 'pob', v)}
                      />
                      <PreviewInput
                        label="Time of Birth"
                        value={draft.tob}
                        onChange={(v) => updateDraftField(idx, 'tob', v)}
                      />
                      <PreviewInput
                        label="Marital Status"
                        value={draft.maritalStatus}
                        onChange={(v) => updateDraftField(idx, 'maritalStatus', v)}
                      />
                      <PreviewInput
                        label="Mobile"
                        value={draft.mobile}
                        onChange={(v) => updateDraftField(idx, 'mobile', v)}
                      />
                      <PreviewInput
                        label="Education"
                        value={draft.education}
                        onChange={(v) => updateDraftField(idx, 'education', v)}
                        full
                      />
                      <PreviewInput
                        label="Work Experience"
                        value={draft.workExperience}
                        onChange={(v) => updateDraftField(idx, 'workExperience', v)}
                        full
                      />
                      <PreviewInput
                        label="Salary / Package"
                        value={draft.salary}
                        onChange={(v) => updateDraftField(idx, 'salary', v)}
                        full
                      />
                      <PreviewInput
                        label="Father"
                        value={draft.father}
                        onChange={(v) => updateDraftField(idx, 'father', v)}
                      />
                      <PreviewInput
                        label="Mother"
                        value={draft.mother}
                        onChange={(v) => updateDraftField(idx, 'mother', v)}
                      />
                      <PreviewInput
                        label="Siblings"
                        value={draft.sibling}
                        onChange={(v) => updateDraftField(idx, 'sibling', v)}
                        full
                      />
                      <PreviewInput
                        label="Address"
                        value={draft.address}
                        onChange={(v) => updateDraftField(idx, 'address', v)}
                        full
                      />
                      <PreviewInput
                        label="Gotras to Avoid"
                        value={draft.gotrasToAvoid}
                        onChange={(v) => updateDraftField(idx, 'gotrasToAvoid', v)}
                        full
                      />
                      <PreviewInput
                        label="Preference"
                        value={draft.preference}
                        onChange={(v) => updateDraftField(idx, 'preference', v)}
                        full
                      />
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                          More Info (Extra Details)
                        </label>
                        <textarea
                          rows={2}
                          value={draft.moreInfo}
                          placeholder="—"
                          onChange={(e) => updateDraftField(idx, 'moreInfo', e.target.value)}
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200 bg-white flex items-center justify-between gap-2 shrink-0">
          <p className="text-xs text-slate-500">
            All raw text is preserved alongside structured fields.
          </p>
          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={drafts.length === 0 || saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-xs transition-colors cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              Save {drafts.length > 1 ? `${drafts.length} Biodatas` : 'Biodata'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

const PreviewInput: React.FC<{
  label: string;
  value: string;
  onChange?: (val: string) => void;
  full?: boolean;
  readOnly?: boolean;
}> = ({ label, value, onChange, full, readOnly }) => (
  <div className={full ? 'sm:col-span-2' : ''}>
    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">{label}</label>
    <input
      type="text"
      value={value}
      readOnly={readOnly}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder="—"
      className={`w-full rounded-lg border px-2.5 py-2 sm:py-1.5 text-base sm:text-xs ${
        readOnly
          ? 'bg-slate-50 border-slate-200 text-slate-600'
          : 'bg-white border-slate-200 text-slate-800 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/20'
      }`}
    />
  </div>
);
