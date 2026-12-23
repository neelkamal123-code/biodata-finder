import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCheck2,
  Sparkles,
  Loader2,
  Edit3,
  Save,
  Eye,
  EyeOff,
  Trash2,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  FileText,
  ShieldCheck,
  IndianRupee,
  MapPin,
  ListChecks,
  Briefcase,
  GraduationCap,
  FileSearch,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Info,
  Plus,
  Upload,
  ImagePlus,
  X,
  Code2,
  Table2,
  LayoutList,
  Link2,
  Globe,
  Award,
  Newspaper,
  UserCheck,
  FileSpreadsheet,
  Paperclip,
  Download,
  Image as ImageIcon,
  Check,
} from 'lucide-react';
import { api, compressImageFile } from '../api';
import type {
  BiodataRecord,
  CandidateDocument,
  ExternalBadgeTone,
  ExternalChecklistItem,
  ExternalProofLink,
  ExternalSectionKind,
  ExternalSummaryBadge,
  ExternalSummaryReport,
  ExternalSummarySection as ReportSection,
  ExternalTableData,
  ProofLinkType,
} from '../types';

interface ExternalSummarySectionProps {
  record: BiodataRecord;
  isAdmin: boolean;
  onUpdated: (record: BiodataRecord, toastMsg?: string) => void;
  onToast: (msg: string) => void;
}

interface AttachedFile {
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

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error(`Could not read ${file.name}`));
    reader.onload = () => resolve(String(reader.result || ''));
    reader.readAsText(file);
  });
}

const BADGE_TONE_STYLES: Record<
  ExternalBadgeTone,
  { pill: string; dot: string; label: string }
> = {
  green: {
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    label: 'Green (Verified)',
  },
  amber: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    label: 'Amber (Pending)',
  },
  blue: {
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    label: 'Blue (Info / Spec)',
  },
  rose: {
    pill: 'bg-rose-50 text-rose-800 border-rose-200',
    dot: 'bg-rose-500',
    label: 'Red (Flag / Alert)',
  },
  indigo: {
    pill: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-500',
    label: 'Indigo (Highlight)',
  },
  slate: {
    pill: 'bg-slate-100 text-slate-700 border-slate-200',
    dot: 'bg-slate-400',
    label: 'Slate (Neutral)',
  },
};

const PROOF_TYPE_META: Record<
  ProofLinkType,
  {
    label: string;
    chipClass: string;
    icon: React.ReactNode;
  }
> = {
  pdf: {
    label: 'PDF',
    chipClass: 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100 hover:border-rose-300',
    icon: <FileText className="w-3.5 h-3.5 text-rose-600 shrink-0" />,
  },
  result: {
    label: 'Result',
    chipClass:
      'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300',
    icon: <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />,
  },
  official: {
    label: 'Official',
    chipClass:
      'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100 hover:border-teal-300',
    icon: <ShieldCheck className="w-3.5 h-3.5 text-teal-600 shrink-0" />,
  },
  document: {
    label: 'Document',
    chipClass:
      'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100 hover:border-amber-300',
    icon: <FileSpreadsheet className="w-3.5 h-3.5 text-amber-600 shrink-0" />,
  },
  profile: {
    label: 'Profile',
    chipClass:
      'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100 hover:border-indigo-300',
    icon: <UserCheck className="w-3.5 h-3.5 text-indigo-600 shrink-0" />,
  },
  map: {
    label: 'Location',
    chipClass: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100 hover:border-sky-300',
    icon: <MapPin className="w-3.5 h-3.5 text-sky-600 shrink-0" />,
  },
  news: {
    label: 'News',
    chipClass:
      'bg-violet-50 text-violet-800 border-violet-200 hover:bg-violet-100 hover:border-violet-300',
    icon: <Newspaper className="w-3.5 h-3.5 text-violet-600 shrink-0" />,
  },
  link: {
    label: 'Link',
    chipClass:
      'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 hover:border-slate-300',
    icon: <Globe className="w-3.5 h-3.5 text-slate-600 shrink-0" />,
  },
};

function getSectionIcon(kind?: ExternalSectionKind): React.ReactNode {
  switch (kind) {
    case 'record':
      return <ShieldCheck className="w-4 h-4 text-teal-600 shrink-0" />;
    case 'salary':
      return <IndianRupee className="w-4 h-4 text-emerald-600 shrink-0" />;
    case 'location':
      return <MapPin className="w-4 h-4 text-sky-600 shrink-0" />;
    case 'checklist':
      return <ListChecks className="w-4 h-4 text-amber-600 shrink-0" />;
    case 'career':
      return <Briefcase className="w-4 h-4 text-indigo-600 shrink-0" />;
    case 'education':
      return <GraduationCap className="w-4 h-4 text-violet-600 shrink-0" />;
    case 'background':
      return <FileSearch className="w-4 h-4 text-slate-600 shrink-0" />;
    default:
      return <FileText className="w-4 h-4 text-teal-600 shrink-0" />;
  }
}

function collectAllProofLinks(report: ExternalSummaryReport): ExternalProofLink[] {
  const seen = new Set<string>();
  const out: ExternalProofLink[] = [];
  const pushLink = (lnk: ExternalProofLink) => {
    if (!lnk?.url || seen.has(lnk.url)) return;
    seen.add(lnk.url);
    out.push(lnk);
  };
  (report.proofLinks || []).forEach(pushLink);
  (report.sections || []).forEach((s) => (s.proofLinks || []).forEach(pushLink));
  return out;
}

const PASTE_PLACEHOLDER = `Paste any external summary, verification report, or Markdown notes here...

Examples:
• Govt / PSU job verification (Official result, roll number, pay level, salary breakdown table, posting/transfer rules, checklist, official PDF links)
• Private company / LinkedIn career research & background notes
• College / degree verification or general Markdown notes with links & tables

Click "AI Smart Format" to automatically organize into Hero Status Badges, Audit Cards, Responsive Tables & Clickable Proof Buttons!`;

export const ExternalSummarySection: React.FC<ExternalSummarySectionProps> = ({
  record,
  isAdmin,
  onUpdated,
  onToast,
}) => {
  const report = record.externalSummary || null;
  const docs = record.externalDocs || [];
  const hasReport = Boolean(report);
  const hasDocs = docs.length > 0;
  const hasAnyContent = hasReport || hasDocs;
  const visibleToFamily =
    typeof record.externalSummaryVisibleToFamily === 'boolean'
      ? record.externalSummaryVisibleToFamily
      : hasAnyContent;

  const [expanded, setExpanded] = useState<boolean>(hasAnyContent);
  const [editing, setEditing] = useState(false);
  const [editorTab, setEditorTab] = useState<'paste' | 'preview'>('paste');

  // Document upload / rename state (Admin only)
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docLabelDraft, setDocLabelDraft] = useState('');
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [renameDocValue, setRenameDocValue] = useState('');
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const docUploadInputRef = useRef<HTMLInputElement | null>(null);

  // Editor state (Admin only)
  const [rawInput, setRawInput] = useState('');
  const [attachments, setAttachments] = useState<AttachedFile[]>([]);
  const [draftReport, setDraftReport] = useState<ExternalSummaryReport | null>(null);
  const [draftVisibleToFamily, setDraftVisibleToFamily] = useState(true);
  const [parsingAi, setParsingAi] = useState(false);
  const [parsingMd, setParsingMd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fine-tune badge & proof-link inputs + JSON editor
  const [newBadgeLabel, setNewBadgeLabel] = useState('');
  const [newBadgeTone, setNewBadgeTone] = useState<ExternalBadgeTone>('green');
  const [newLinkLabel, setNewLinkLabel] = useState('');
  const [newLinkUrl, setNewLinkUrl] = useState('');
  const [newLinkType, setNewLinkType] = useState<ProofLinkType>('official');
  const [showJsonEditor, setShowJsonEditor] = useState(false);
  const [jsonText, setJsonText] = useState('');
  const [jsonError, setJsonError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setEditing(false);
    setError(null);
    setAttachments([]);
    setShowJsonEditor(false);
    setJsonError(null);
    setRenamingDocId(null);
    setDocLabelDraft('');
    setExpanded(Boolean(record.externalSummary) || (record.externalDocs?.length || 0) > 0);
  }, [record.id]);

  // Family viewers ONLY see this section when a report or docs exist AND Admin made it visible
  if (!isAdmin) {
    if (!hasAnyContent || !visibleToFamily) return null;
    return (
      <section className="rounded-2xl border border-teal-200/90 bg-gradient-to-b from-teal-50/40 to-white overflow-hidden shadow-2xs">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className={`w-full px-4 py-3 bg-teal-50/70 hover:bg-teal-100/50 transition-colors flex items-center justify-between gap-2 text-left cursor-pointer ${
            expanded ? 'border-b border-teal-100' : ''
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-teal-900 truncate">
              {report?.title || 'Relevant Documents & Summary'}
            </h3>
            {hasDocs && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/90 text-teal-800 border border-teal-200 shrink-0">
                <Paperclip className="w-2.5 h-2.5" />
                {docs.length} {docs.length === 1 ? 'Doc' : 'Docs'}
              </span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 shrink-0">
            <span>{expanded ? 'Collapse' : 'Expand'}</span>
            {expanded ? (
              <ChevronUp className="w-4 h-4 text-teal-600" />
            ) : (
              <ChevronDown className="w-4 h-4 text-teal-600" />
            )}
          </span>
        </button>
        {expanded && (
          <div className="p-3.5 sm:p-4 space-y-3.5">
            {report && <StructuredReportCard report={report} fallbackName={record.name} />}
            {hasDocs && <RelevantDocsPanel docs={docs} isAdmin={false} />}
          </div>
        )}
      </section>
    );
  }

  /* ==================== ADMIN HANDLERS ==================== */

  const openEditor = (startTab: 'paste' | 'preview' = 'paste') => {
    setRawInput(report?.rawMarkdown || '');
    setDraftReport(report ? structuredClone(report) : null);
    setDraftVisibleToFamily(hasReport ? visibleToFamily : true);
    setJsonText(report ? JSON.stringify(report, null, 2) : '');
    setJsonError(null);
    setShowJsonEditor(false);
    setAttachments([]);
    setError(null);
    setEditorTab(report && startTab === 'preview' ? 'preview' : 'paste');
    setExpanded(true);
    setEditing(true);
  };

  const handleParse = async (useAi: boolean, saveImmediately = false) => {
    const trimmed = rawInput.trim();
    if (!trimmed && attachments.length === 0) {
      setError('Paste summary text/Markdown or attach a file/screenshot first.');
      return;
    }
    if (parsingAi || parsingMd || saving) return;

    if (useAi) setParsingAi(true);
    else setParsingMd(true);
    setError(null);

    try {
      const res = await api.parseExternalSummary(record.id, {
        rawText: trimmed,
        useAi,
        attachments: attachments.map((a) => ({ dataUrl: a.dataUrl, name: a.name })),
        save: saveImmediately,
      });

      setDraftReport(res.report);
      setJsonText(JSON.stringify(res.report, null, 2));
      setJsonError(null);

      if (saveImmediately && res.record) {
        setEditing(false);
        setAttachments([]);
        onUpdated(
          res.record,
          res.aiUsed
            ? 'External summary AI-formatted & saved'
            : 'External summary formatted & saved'
        );
      } else {
        setEditorTab('preview');
        onToast(
          res.aiUsed
            ? 'AI formatted report ready — review & click Save Report'
            : 'Markdown formatted — review & click Save Report'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not format external summary';
      setError(msg);
      onToast(msg);
    } finally {
      setParsingAi(false);
      setParsingMd(false);
    }
  };

  const handleImportTextOrJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const content = await readFileAsText(file);
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(content);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.sections)) {
          const imported: ExternalSummaryReport = {
            title: String(parsed.title || 'External Summary & Verification'),
            subjectName: parsed.subjectName || record.name,
            subtitle: parsed.subtitle || '',
            overview: parsed.overview || '',
            badges: Array.isArray(parsed.badges) ? parsed.badges : [],
            sections: parsed.sections,
            proofLinks: Array.isArray(parsed.proofLinks) ? parsed.proofLinks : [],
            rawMarkdown: parsed.rawMarkdown || '',
            parsedWithAi: Boolean(parsed.parsedWithAi),
            model: parsed.model || 'imported-json',
            updatedAt: new Date().toISOString(),
          };
          setDraftReport(imported);
          setJsonText(JSON.stringify(imported, null, 2));
          setRawInput(imported.rawMarkdown || '');
          setEditorTab('preview');
          onToast(`Loaded JSON report from ${file.name}`);
          return;
        }
      }
      setRawInput(content);
      onToast(`Loaded ${file.name} — click AI Smart Format or Quick Markdown Format`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read selected file');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleMediaSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setError(null);
    try {
      const added: AttachedFile[] = [];
      for (const file of files.slice(0, 6)) {
        const isPdf = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
        if (isPdf) {
          if (file.size > 4.5 * 1024 * 1024) {
            setError(`"${file.name}" exceeds 4.5 MB. Please upload a smaller PDF or screenshots.`);
            continue;
          }
          const dataUrl = await readFileAsDataUrl(file);
          added.push({ id: `${Date.now()}_${Math.random()}`, name: file.name, isPdf: true, dataUrl });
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
        setAttachments((prev) => [...prev, ...added].slice(0, 6));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach selected media');
    } finally {
      if (mediaInputRef.current) mediaInputRef.current.value = '';
    }
  };

  const handleSaveDraft = async () => {
    if (!draftReport || saving) return;
    setSaving(true);
    setError(null);
    try {
      const toSave: ExternalSummaryReport = {
        ...draftReport,
        rawMarkdown: rawInput.trim() || draftReport.rawMarkdown || '',
        updatedAt: new Date().toISOString(),
      };
      const res = await api.updateBiodata(record.id, {
        externalSummary: toSave,
        externalSummaryVisibleToFamily: draftVisibleToFamily,
      });
      setEditing(false);
      setAttachments([]);
      onUpdated(res.record, 'External Summary saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save External Summary');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFamilyVisibility = async () => {
    if (!hasAnyContent || toggling) return;
    const next = !visibleToFamily;
    setToggling(true);
    setError(null);
    try {
      const res = await api.updateBiodata(record.id, {
        externalSummaryVisibleToFamily: next,
      });
      onUpdated(
        res.record,
        next
          ? 'External Summary & Docs are now visible to Family'
          : 'External Summary & Docs hidden from Family (Admin only)'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update visibility');
    } finally {
      setToggling(false);
    }
  };

  const handleUploadRelevantDocs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || uploadingDoc) return;
    setUploadingDoc(true);
    setError(null);
    setExpanded(true);
    try {
      let latest = record;
      let uploadedCount = 0;
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const isImage = file.type.startsWith('image/');
        let dataUrl: string;
        if (isImage) {
          dataUrl = await compressImageFile(file, 1800, 0.86);
        } else {
          if (file.size > 4.5 * 1024 * 1024) {
            setError(`"${file.name}" is larger than 4.5 MB. Please upload a smaller file.`);
            continue;
          }
          dataUrl = await readFileAsDataUrl(file);
        }
        const customLabel =
          files.length === 1 && docLabelDraft.trim() ? docLabelDraft.trim() : undefined;
        const res = await api.uploadDocument(record.id, {
          dataUrl,
          name: file.name,
          label: customLabel,
        });
        latest = res.record;
        uploadedCount++;
      }
      if (uploadedCount > 0) {
        setDocLabelDraft('');
        onUpdated(
          latest,
          `Uploaded ${uploadedCount} document${uploadedCount === 1 ? '' : 's'} (visible to Family)`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload document';
      setError(msg);
      onToast(msg);
    } finally {
      setUploadingDoc(false);
      if (docUploadInputRef.current) docUploadInputRef.current.value = '';
    }
  };

  const handleRenameDoc = async (docId: string) => {
    const trimmed = renameDocValue.trim();
    if (!trimmed) return;
    setBusyDocId(docId);
    try {
      const res = await api.renameDocument(record.id, docId, trimmed);
      setRenamingDocId(null);
      onUpdated(res.record, 'Document title updated');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not rename document');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDeleteDoc = async (doc: CandidateDocument) => {
    if (!window.confirm(`Delete "${doc.label || doc.name}"?`)) return;
    setBusyDocId(doc.id);
    try {
      const res = await api.deleteDocument(record.id, doc.id);
      onUpdated(res.record, 'Document removed');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not delete document');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDeleteReport = async () => {
    if (saving) return;
    if (!window.confirm('Remove this External Summary from the candidate profile?')) return;
    setSaving(true);
    try {
      const res = await api.updateBiodata(record.id, {
        externalSummary: null,
        externalSummaryVisibleToFamily: docs.length > 0 ? visibleToFamily : false,
      });
      setEditing(false);
      setDraftReport(null);
      onUpdated(res.record, 'External Summary removed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove External Summary');
    } finally {
      setSaving(false);
    }
  };

  const updateDraftField = <K extends keyof ExternalSummaryReport>(
    key: K,
    value: ExternalSummaryReport[K]
  ) => {
    setDraftReport((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: value };
      setJsonText(JSON.stringify(next, null, 2));
      return next;
    });
  };

  const handleAddBadge = () => {
    const label = newBadgeLabel.trim();
    if (!label || !draftReport) return;
    updateDraftField('badges', [...(draftReport.badges || []), { label, tone: newBadgeTone }]);
    setNewBadgeLabel('');
  };

  const handleRemoveBadge = (idx: number) => {
    if (!draftReport) return;
    updateDraftField(
      'badges',
      (draftReport.badges || []).filter((_, i) => i !== idx)
    );
  };

  const handleAddProofLink = () => {
    const label = newLinkLabel.trim();
    const url = newLinkUrl.trim();
    if (!label || !url || !draftReport) return;
    const normalizedUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    updateDraftField('proofLinks', [
      ...(draftReport.proofLinks || []),
      { label, url: normalizedUrl, type: newLinkType },
    ]);
    setNewLinkLabel('');
    setNewLinkUrl('');
  };

  const handleRemoveProofLink = (idx: number) => {
    if (!draftReport) return;
    updateDraftField(
      'proofLinks',
      (draftReport.proofLinks || []).filter((_, i) => i !== idx)
    );
  };

  const handleApplyJson = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.sections)) {
        setJsonError('JSON must be an object with a "sections" array.');
        return;
      }
      setDraftReport({
        title: String(parsed.title || 'External Summary & Verification'),
        subjectName: parsed.subjectName || record.name,
        subtitle: parsed.subtitle || '',
        overview: parsed.overview || '',
        badges: Array.isArray(parsed.badges) ? parsed.badges : [],
        sections: parsed.sections,
        proofLinks: Array.isArray(parsed.proofLinks) ? parsed.proofLinks : [],
        rawMarkdown: parsed.rawMarkdown || rawInput,
        parsedWithAi: Boolean(parsed.parsedWithAi),
        model: parsed.model,
        updatedAt: new Date().toISOString(),
      });
      setJsonError(null);
      onToast('JSON changes applied to preview');
    } catch (err) {
      setJsonError(err instanceof Error ? err.message : 'Invalid JSON syntax');
    }
  };

  const isBodyVisible = expanded || editing || Boolean(error);

  return (
    <section className="rounded-2xl border border-teal-200 bg-white overflow-hidden shadow-2xs">
      {/* Header Bar */}
      <div
        className={`px-4 py-3 bg-teal-50/75 flex items-center justify-between gap-2 flex-wrap ${
          isBodyVisible ? 'border-b border-teal-100' : ''
        }`}
      >
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={isBodyVisible}
          className="flex items-center gap-2 min-w-0 text-left cursor-pointer group"
        >
          <FileCheck2 className="w-4 h-4 text-teal-700 shrink-0" />
          <span className="text-xs font-bold uppercase tracking-wider text-teal-900">
            External Summary &amp; Docs
          </span>
          {hasDocs && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white text-teal-800 border border-teal-200">
              <Paperclip className="w-2.5 h-2.5" />
              {docs.length}
            </span>
          )}
          {hasAnyContent && (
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
          <span className="p-0.5 rounded-md text-teal-700 group-hover:bg-teal-100/80 transition-colors">
            {isBodyVisible ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </span>
        </button>

        {/* Admin-Only Actions */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {hasAnyContent && !editing && (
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
          )}

          {!editing && (
            <>
              <input
                ref={docUploadInputRef}
                type="file"
                accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.md,image/*"
                multiple
                onChange={handleUploadRelevantDocs}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => docUploadInputRef.current?.click()}
                disabled={uploadingDoc}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-teal-200 text-teal-800 text-xs font-semibold hover:bg-teal-50 cursor-pointer disabled:opacity-60"
              >
                {uploadingDoc ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {uploadingDoc ? 'Uploading...' : 'Upload Docs'}
              </button>
            </>
          )}

          {hasReport && !editing && (
            <>
              <button
                type="button"
                onClick={() => openEditor('preview')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" /> Edit
              </button>

              <button
                type="button"
                onClick={() => openEditor('paste')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5" /> Re-parse
              </button>
            </>
          )}

          {!hasReport && !editing && (
            <button
              type="button"
              onClick={() => openEditor('paste')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-teal-600 to-emerald-600 text-white text-xs font-semibold hover:from-teal-700 hover:to-emerald-700 cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" /> Add Summary
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      {isBodyVisible && (
        <div className="p-3.5 sm:p-4 space-y-3">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {error}
            </div>
          )}

          {editing ? (
            <div className="space-y-4">
              {/* Editor Top Bar */}
              <div className="flex items-center justify-between gap-2 bg-teal-50/80 border border-teal-200 rounded-xl px-3 py-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setEditorTab('paste')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      editorTab === 'paste'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    1. Paste / Upload
                  </button>
                  <button
                    type="button"
                    disabled={!draftReport}
                    onClick={() => setEditorTab('preview')}
                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      editorTab === 'preview'
                        ? 'bg-teal-700 text-white shadow-2xs'
                        : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    2. Preview &amp; Edit
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  {hasReport && (
                    <button
                      type="button"
                      onClick={handleDeleteReport}
                      disabled={saving}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(false);
                      setError(null);
                    }}
                    disabled={saving}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-white cursor-pointer"
                  >
                    Cancel
                  </button>
                  {draftReport && (
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={saving}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 cursor-pointer disabled:opacity-60 shadow-2xs"
                    >
                      {saving ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Save className="w-3.5 h-3.5" />
                      )}
                      Save Report
                    </button>
                  )}
                </div>
              </div>

              {/* TAB 1: PASTE / UPLOAD & AI PARSE */}
              {editorTab === 'paste' && (
                <div className="space-y-3">
                  {/* File / Screenshot Upload Bar */}
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-slate-700">
                      Paste verification report, Markdown, or research notes:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".md,.txt,.json,text/markdown,text/plain,application/json"
                        onChange={handleImportTextOrJson}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-teal-600" />
                        .md / .txt / .json
                      </button>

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
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-indigo-600" />
                        PDF / Screenshot
                      </button>
                    </div>
                  </div>

                  {attachments.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map((att) => (
                        <span
                          key={att.id}
                          className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-xs font-medium text-indigo-800"
                        >
                          <FileText className="w-3.5 h-3.5 shrink-0" />
                          <span className="max-w-[160px] truncate">{att.name}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setAttachments((prev) => prev.filter((a) => a.id !== att.id))
                            }
                            className="p-0.5 rounded-full hover:bg-indigo-100 cursor-pointer"
                            aria-label="Remove attachment"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    rows={10}
                    value={rawInput}
                    onChange={(e) => setRawInput(e.target.value)}
                    placeholder={PASTE_PLACEHOLDER}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base sm:text-sm text-slate-800 leading-relaxed focus:outline-none focus:border-teal-500 font-mono"
                  />

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={draftVisibleToFamily}
                        onChange={(e) => setDraftVisibleToFamily(e.target.checked)}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      Show to Family viewers once saved
                    </label>

                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => handleParse(false, false)}
                        disabled={parsingMd || parsingAi || !rawInput.trim()}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        {parsingMd ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FileText className="w-3.5 h-3.5 text-slate-600" />
                        )}
                        Quick Markdown Format
                      </button>

                      <button
                        type="button"
                        onClick={() => handleParse(true, false)}
                        disabled={
                          parsingAi || parsingMd || (!rawInput.trim() && attachments.length === 0)
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-teal-600 to-emerald-600 text-white text-xs font-semibold hover:from-teal-700 hover:to-emerald-700 disabled:opacity-50 cursor-pointer shadow-xs"
                      >
                        {parsingAi ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {parsingAi ? 'AI Formatting...' : 'AI Smart Format & Preview'}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: LIVE PREVIEW & FINE-TUNE */}
              {editorTab === 'preview' && draftReport && (
                <div className="space-y-4">
                  {/* Live Structured Card Preview */}
                  <div className="rounded-2xl border-2 border-dashed border-teal-200 bg-teal-50/20 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-teal-800">
                        Live Report Card Preview
                      </span>
                      {draftReport.parsedWithAi && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 border border-indigo-200 text-[10px] font-semibold text-indigo-700">
                          <Sparkles className="w-3 h-3" /> AI Structured
                        </span>
                      )}
                    </div>
                    <StructuredReportCard report={draftReport} fallbackName={record.name} />
                  </div>

                  {/* Quick Hero & Badges & Links Editor */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                      Quick Edit Hero, Badges &amp; Proof Links
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Report Title
                        </label>
                        <input
                          type="text"
                          value={draftReport.title || ''}
                          onChange={(e) => updateDraftField('title', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Subtitle / Post / Role
                        </label>
                        <input
                          type="text"
                          value={draftReport.subtitle || ''}
                          onChange={(e) => updateDraftField('subtitle', e.target.value)}
                          placeholder="e.g., Scientific Assistant, IMD (Pay Level 6)"
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Hero Summary / Takeaway
                        </label>
                        <textarea
                          rows={2}
                          value={draftReport.overview || ''}
                          onChange={(e) => updateDraftField('overview', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                      </div>
                    </div>

                    {/* Status Badges Manager */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Status Badges
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        {(draftReport.badges || []).map((b, i) => {
                          const st = BADGE_TONE_STYLES[b.tone] || BADGE_TONE_STYLES.slate;
                          return (
                            <span
                              key={i}
                              className={`inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-semibold border ${st.pill}`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                              {b.label}
                              <button
                                type="button"
                                onClick={() => handleRemoveBadge(i)}
                                className="p-0.5 rounded-full hover:bg-black/10 cursor-pointer"
                                aria-label="Remove badge"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap pt-1">
                        <input
                          type="text"
                          value={newBadgeLabel}
                          onChange={(e) => setNewBadgeLabel(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddBadge();
                            }
                          }}
                          placeholder="Add badge (e.g. Official Result Found)"
                          className="flex-1 min-w-[160px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                        <select
                          value={newBadgeTone}
                          onChange={(e) => setNewBadgeTone(e.target.value as ExternalBadgeTone)}
                          className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-base sm:text-xs text-slate-700"
                        >
                          {(Object.keys(BADGE_TONE_STYLES) as ExternalBadgeTone[]).map((t) => (
                            <option key={t} value={t}>
                              {BADGE_TONE_STYLES[t].label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAddBadge}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                      </div>
                    </div>

                    {/* Top Proof Links Manager */}
                    <div className="space-y-1.5 pt-2 border-t border-slate-200/80">
                      <label className="block text-[11px] font-semibold text-slate-500">
                        Top Proof / Source Links
                      </label>
                      {(draftReport.proofLinks || []).length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {(draftReport.proofLinks || []).map((lnk, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-medium text-slate-700"
                            >
                              <Link2 className="w-3 h-3 text-teal-600 shrink-0" />
                              <span className="max-w-[180px] truncate">{lnk.label}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveProofLink(i)}
                                className="p-0.5 rounded-full hover:bg-slate-100 cursor-pointer"
                                aria-label="Remove proof link"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newLinkLabel}
                          onChange={(e) => setNewLinkLabel(e.target.value)}
                          placeholder="Button label (e.g. View Official IMD Result PDF)"
                          className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                        <input
                          type="url"
                          value={newLinkUrl}
                          onChange={(e) => setNewLinkUrl(e.target.value)}
                          placeholder="https://..."
                          className="sm:col-span-4 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:text-xs text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                        <select
                          value={newLinkType}
                          onChange={(e) => setNewLinkType(e.target.value as ProofLinkType)}
                          className="sm:col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-base sm:text-xs text-slate-700"
                        >
                          {(Object.keys(PROOF_TYPE_META) as ProofLinkType[]).map((t) => (
                            <option key={t} value={t}>
                              {PROOF_TYPE_META[t].label}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAddProofLink}
                          className="sm:col-span-2 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add
                        </button>
                      </div>
                    </div>

                    {/* Family visibility + Advanced JSON Editor Toggle */}
                    <div className="flex items-center justify-between gap-2 flex-wrap pt-2 border-t border-slate-200/80">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={draftVisibleToFamily}
                          onChange={(e) => setDraftVisibleToFamily(e.target.checked)}
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        Visible to Family viewers
                      </label>

                      <button
                        type="button"
                        onClick={() => {
                          if (!showJsonEditor) {
                            setJsonText(JSON.stringify(draftReport, null, 2));
                            setJsonError(null);
                          }
                          setShowJsonEditor((v) => !v);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        {showJsonEditor ? 'Hide Structured JSON' : 'Edit Structured JSON'}
                      </button>
                    </div>

                    {showJsonEditor && (
                      <div className="space-y-2 pt-1">
                        <textarea
                          rows={12}
                          value={jsonText}
                          onChange={(e) => setJsonText(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs font-mono text-slate-800 focus:outline-none focus:border-teal-500"
                        />
                        {jsonError && (
                          <p className="text-xs text-rose-600 font-medium">{jsonError}</p>
                        )}
                        <div className="flex justify-end">
                          <button
                            type="button"
                            onClick={handleApplyJson}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer"
                          >
                            Apply JSON to Preview
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : !hasReport && !hasDocs ? (
            <div className="text-xs text-slate-600 leading-relaxed flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <span>
                Paste any external verification report (govt job result, salary breakdown, posting
                rules, company/background check) or upload relevant PDFs/documents so family can
                view them cleanly.
              </span>
            </div>
          ) : (
            <div className="space-y-3.5">
              {report && <StructuredReportCard report={report} fallbackName={record.name} />}

              <RelevantDocsPanel
                docs={docs}
                isAdmin={true}
                uploadingDoc={uploadingDoc}
                docLabelDraft={docLabelDraft}
                onDocLabelDraftChange={setDocLabelDraft}
                onTriggerUpload={() => docUploadInputRef.current?.click()}
                renamingDocId={renamingDocId}
                renameDocValue={renameDocValue}
                busyDocId={busyDocId}
                onStartRename={(doc) => {
                  setRenamingDocId(doc.id);
                  setRenameDocValue(doc.label || doc.name);
                }}
                onRenameValueChange={setRenameDocValue}
                onCancelRename={() => setRenamingDocId(null)}
                onConfirmRename={handleRenameDoc}
                onDeleteDoc={handleDeleteDoc}
              />
            </div>
          )}
        </div>
      )}
    </section>
  );
};

/* ============================================================================
 * STRUCTURED REPORT CARD / DASHBOARD RENDERER
 * ========================================================================== */

const StructuredReportCard: React.FC<{
  report: ExternalSummaryReport;
  fallbackName: string;
}> = ({ report, fallbackName }) => {
  const sections = report.sections || [];
  const allProofLinks = useMemo(() => collectAllProofLinks(report), [report]);
  const [proofFilter, setProofFilter] = useState<'ALL' | ProofLinkType>('ALL');

  const [openMap, setOpenMap] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    sections.forEach((sec, idx) => {
      map[sec.id || String(idx)] =
        typeof sec.defaultOpen === 'boolean' ? sec.defaultOpen : idx < 2;
    });
    return map;
  });

  useEffect(() => {
    const map: Record<string, boolean> = {};
    sections.forEach((sec, idx) => {
      map[sec.id || String(idx)] =
        typeof sec.defaultOpen === 'boolean' ? sec.defaultOpen : idx < 2;
    });
    setOpenMap(map);
    setProofFilter('ALL');
  }, [report.updatedAt, sections.length]);

  const availableProofTypes = useMemo(() => {
    const types = new Set<ProofLinkType>();
    allProofLinks.forEach((l) => types.add(l.type || 'link'));
    return Array.from(types);
  }, [allProofLinks]);

  const filteredProofLinks = useMemo(
    () =>
      proofFilter === 'ALL'
        ? allProofLinks
        : allProofLinks.filter((l) => (l.type || 'link') === proofFilter),
    [allProofLinks, proofFilter]
  );

  const anyClosed = sections.some((sec, idx) => !openMap[sec.id || String(idx)]);

  const toggleAllSections = () => {
    const nextOpen = anyClosed;
    const map: Record<string, boolean> = {};
    sections.forEach((sec, idx) => {
      map[sec.id || String(idx)] = nextOpen;
    });
    setOpenMap(map);
  };

  return (
    <div className="space-y-3.5">
      {/* 1. TOP HERO SUMMARY CARD */}
      <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50/60 via-white to-slate-50/70 p-3.5 sm:p-4 space-y-3">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
                {report.title || 'External Summary'}
              </div>
              <h4 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                {report.subjectName || fallbackName}
              </h4>
              {report.subtitle && (
                <p className="text-xs sm:text-sm font-medium text-slate-600 mt-0.5">
                  {report.subtitle}
                </p>
              )}
            </div>
            {report.updatedAt && (
              <span className="text-[10px] font-medium text-slate-400 shrink-0">
                Updated {new Date(report.updatedAt).toLocaleDateString()}
              </span>
            )}
          </div>

          {/* Status Badge Row */}
          {(report.badges || []).length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1.5">
              {report.badges.map((badge, i) => (
                <StatusBadgePill key={i} badge={badge} />
              ))}
            </div>
          )}
        </div>

        {/* Hero Overview */}
        {report.overview && (
          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed pt-2 border-t border-teal-100/80">
            <MarkdownBlocks text={report.overview} />
          </div>
        )}

        {/* 3. CLICKABLE PROOF BUTTONS / LINK PILLS BAR */}
        {allProofLinks.length > 0 && (
          <div className="pt-2.5 border-t border-teal-100/80 space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                <Link2 className="w-3.5 h-3.5 text-teal-600" />
                Proof &amp; Source Links ({allProofLinks.length})
              </span>

              {allProofLinks.length > 3 && availableProofTypes.length > 1 && (
                <div className="flex items-center gap-1 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setProofFilter('ALL')}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                      proofFilter === 'ALL'
                        ? 'bg-teal-700 text-white border-teal-700'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    All
                  </button>
                  {availableProofTypes.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setProofFilter(t)}
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border cursor-pointer ${
                        proofFilter === t
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {PROOF_TYPE_META[t]?.label || t}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {filteredProofLinks.map((lnk, i) => (
                <ProofLinkPill key={`${lnk.url}-${i}`} link={lnk} />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. CLAIM-BY-CLAIM AUDIT CARDS (COLLAPSIBLE ACCORDIONS) */}
      {sections.length > 0 && (
        <div className="space-y-2.5">
          {sections.length >= 2 && (
            <div className="flex items-center justify-between px-0.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Detailed Sections ({sections.length})
              </span>
              <button
                type="button"
                onClick={toggleAllSections}
                className="text-xs font-semibold text-teal-700 hover:underline cursor-pointer"
              >
                {anyClosed ? 'Expand All' : 'Collapse All'}
              </button>
            </div>
          )}

          {sections.map((sec, idx) => {
            const key = sec.id || String(idx);
            const isOpen = Boolean(openMap[key]);
            return (
              <AuditSectionCard
                key={key}
                section={sec}
                open={isOpen}
                onToggle={() => setOpenMap((prev) => ({ ...prev, [key]: !prev[key] }))}
              />
            );
          })}
        </div>
      )}
    </div>
  );
};

const StatusBadgePill: React.FC<{ badge: ExternalSummaryBadge }> = ({ badge }) => {
  const st = BADGE_TONE_STYLES[badge.tone] || BADGE_TONE_STYLES.slate;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${st.pill}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${st.dot}`} />
      <span>{badge.label}</span>
    </span>
  );
};

const ProofLinkPill: React.FC<{ link: ExternalProofLink }> = ({ link }) => {
  const meta = PROOF_TYPE_META[link.type] || PROOF_TYPE_META.link;
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      title={link.note ? `${link.label} — ${link.note}` : link.url}
      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-colors shadow-2xs max-w-full ${meta.chipClass}`}
    >
      {meta.icon}
      <span className="truncate">{link.label}</span>
      <ExternalLink className="w-3 h-3 shrink-0 opacity-75" />
    </a>
  );
};

const AuditSectionCard: React.FC<{
  section: ReportSection;
  open: boolean;
  onToggle: () => void;
}> = ({ section, open, onToggle }) => {
  const proofCount = section.proofLinks?.length || 0;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-2xs">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
          open ? 'bg-slate-50/90 border-b border-slate-100' : 'hover:bg-slate-50/70'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0 flex-wrap">
          {getSectionIcon(section.kind)}
          <span className="text-xs sm:text-sm font-bold text-slate-900">{section.title}</span>
          {section.badge?.label && <StatusBadgePill badge={section.badge} />}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {proofCount > 0 && !open && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              {proofCount} proof{proofCount === 1 ? '' : 's'}
            </span>
          )}
          {open ? (
            <ChevronUp className="w-4 h-4 text-slate-400" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-400" />
          )}
        </div>
      </button>

      {open && (
        <div className="p-3.5 sm:p-4 space-y-3.5">
          {/* Narrative Summary */}
          {section.summary && (
            <div className="text-xs sm:text-sm text-slate-700 leading-relaxed">
              <MarkdownBlocks text={section.summary} />
            </div>
          )}

          {/* Key-Value Grid */}
          {section.keyValues && section.keyValues.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {section.keyValues.map((kv, i) => {
                const kvTone = kv.tone ? BADGE_TONE_STYLES[kv.tone] : null;
                return (
                  <div
                    key={i}
                    className="rounded-xl bg-slate-50/90 border border-slate-100 px-3 py-2 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wide">
                        {kv.label}
                      </span>
                      {kv.badge && kvTone && (
                        <span
                          className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold border ${kvTone.pill}`}
                        >
                          {kv.badge}
                        </span>
                      )}
                    </div>
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 break-words">
                      {renderInlineMarkdown(kv.value, `kv-${i}`)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 4. RESPONSIVE DATA TABLE */}
          {section.table && section.table.headers.length > 0 && section.table.rows.length > 0 && (
            <ResponsiveDataTable table={section.table} />
          )}

          {/* Verification Checklist */}
          {section.checklist && section.checklist.length > 0 && (
            <div className="space-y-2">
              {section.checklist.map((item, i) => (
                <ChecklistRow key={i} item={item} index={i} />
              ))}
            </div>
          )}

          {/* Bullet Points */}
          {section.bullets && section.bullets.length > 0 && (
            <ul className="space-y-1.5 pl-4 list-disc marker:text-teal-500">
              {section.bullets.map((b, i) => (
                <li key={i} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                  {renderInlineMarkdown(b, `b-${i}`)}
                </li>
              ))}
            </ul>
          )}

          {/* Section Proof Links */}
          {section.proofLinks && section.proofLinks.length > 0 && (
            <div className="pt-2 border-t border-slate-100 flex flex-wrap gap-2">
              {section.proofLinks.map((lnk, i) => (
                <ProofLinkPill key={`${lnk.url}-${i}`} link={lnk} />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const ChecklistRow: React.FC<{ item: ExternalChecklistItem; index: number }> = ({ item, index }) => {
  const styles = {
    verified: {
      wrap: 'bg-emerald-50/60 border-emerald-200/80',
      icon: <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />,
      tag: 'bg-emerald-100 text-emerald-800',
      tagLabel: 'Verified',
    },
    pending: {
      wrap: 'bg-amber-50/60 border-amber-200/80',
      icon: <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />,
      tag: 'bg-amber-100 text-amber-800',
      tagLabel: 'Pending',
    },
    warning: {
      wrap: 'bg-rose-50/60 border-rose-200/80',
      icon: <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />,
      tag: 'bg-rose-100 text-rose-800',
      tagLabel: 'Check',
    },
    info: {
      wrap: 'bg-sky-50/50 border-sky-200/80',
      icon: <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />,
      tag: 'bg-sky-100 text-sky-800',
      tagLabel: 'Note',
    },
  }[item.status || 'info'];

  return (
    <div className={`rounded-xl border px-3 py-2.5 flex items-start gap-2.5 ${styles.wrap}`}>
      {styles.icon}
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
            {renderInlineMarkdown(item.text, `chk-${index}`)}
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${styles.tag}`}
          >
            {styles.tagLabel}
          </span>
        </div>
        {item.detail && (
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">
            {renderInlineMarkdown(item.detail, `chk-d-${index}`)}
          </p>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * RESPONSIVE DATA TABLE (Scrollable Table on Desktop + Stacked Key-Value on Mobile)
 * ========================================================================== */

const TOTAL_ROW_RE = /^(?:total|gross|net|in-?hand|take-?home|ctc|annual|monthly\s+net)/i;

const ResponsiveDataTable: React.FC<{ table: ExternalTableData }> = ({ table }) => {
  const isWide = table.headers.length >= 3;
  const [mobileMode, setMobileMode] = useState<'cards' | 'table'>(isWide ? 'cards' : 'table');

  return (
    <div className="space-y-1.5">
      {(table.caption || isWide) && (
        <div className="flex items-center justify-between gap-2">
          {table.caption ? (
            <span className="text-xs font-semibold text-slate-600">{table.caption}</span>
          ) : (
            <span />
          )}
          {isWide && (
            <button
              type="button"
              onClick={() => setMobileMode((m) => (m === 'cards' ? 'table' : 'cards'))}
              className="sm:hidden inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 px-2 py-0.5 rounded-md bg-teal-50 border border-teal-200 cursor-pointer"
            >
              {mobileMode === 'cards' ? (
                <>
                  <Table2 className="w-3 h-3" /> Table view
                </>
              ) : (
                <>
                  <LayoutList className="w-3 h-3" /> Stacked view
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Mobile Stacked Key-Value View (default for 3+ column tables on small screens) */}
      {isWide && mobileMode === 'cards' && (
        <div className="sm:hidden space-y-2">
          {table.rows.map((row, rIdx) => {
            const isTotal = TOTAL_ROW_RE.test((row[0] || '').trim());
            return (
              <div
                key={rIdx}
                className={`rounded-xl border p-2.5 space-y-1.5 ${
                  isTotal
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-slate-50/80 border-slate-200/80'
                }`}
              >
                <div className="text-xs font-bold text-slate-900">
                  {renderInlineMarkdown(row[0] || '', `mt-h-${rIdx}`)}
                </div>
                <div className="space-y-1 pt-1 border-t border-slate-200/60">
                  {table.headers.slice(1).map((header, cIdx) => {
                    const cellVal = row[cIdx + 1] || '—';
                    return (
                      <div
                        key={cIdx}
                        className="flex items-baseline justify-between gap-2 text-xs"
                      >
                        <span className="text-slate-500 shrink-0">{header}</span>
                        <span
                          className={`text-right break-words ${
                            isTotal ? 'font-bold text-emerald-900' : 'font-semibold text-slate-800'
                          }`}
                        >
                          {renderInlineMarkdown(cellVal, `mt-c-${rIdx}-${cIdx}`)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Horizontally Scrollable Table (always shown on sm+, and on mobile when table mode active) */}
      <div
        className={`overflow-x-auto rounded-xl border border-slate-200 ${
          isWide && mobileMode === 'cards' ? 'hidden sm:block' : 'block'
        }`}
      >
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-600">
              {table.headers.map((h, i) => (
                <th key={i} className="py-2.5 px-3 whitespace-nowrap">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {table.rows.map((row, rIdx) => {
              const isTotal = TOTAL_ROW_RE.test((row[0] || '').trim());
              return (
                <tr
                  key={rIdx}
                  className={
                    isTotal
                      ? 'bg-emerald-50/70 font-bold text-emerald-950'
                      : rIdx % 2 === 1
                      ? 'bg-slate-50/40'
                      : 'bg-white'
                  }
                >
                  {table.headers.map((_, cIdx) => (
                    <td
                      key={cIdx}
                      className={`py-2 px-3 align-top ${
                        cIdx === 0
                          ? 'font-semibold text-slate-900'
                          : isTotal
                          ? 'font-bold text-emerald-900'
                          : 'text-slate-700'
                      }`}
                    >
                      {renderInlineMarkdown(row[cIdx] || '—', `td-${rIdx}-${cIdx}`)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * SAFE MARKDOWN INLINE & BLOCK RENDERER
 * ========================================================================== */

function renderInlineMarkdown(line: string, keyPrefix: string, depth = 0): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  // Matches [Label](https://...) OR **bold** OR `code` OR *italic*
  const tokenRe =
    /\[([^\]]+)\]\((https?:\/\/(?:[^\s()]+|\([^\s()]*\))+)\)|\*\*([^*]+)\*\*|`([^`]+)`|\*([^*]+)\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(line.slice(lastIndex, match.index));
    }

    if (match[1] && match[2]) {
      nodes.push(
        <a
          key={`${keyPrefix}-a-${idx++}`}
          href={match[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-baseline gap-0.5 font-semibold text-teal-700 underline decoration-teal-300 underline-offset-2 hover:text-teal-900 hover:decoration-teal-600 break-words"
        >
          <span>{match[1]}</span>
          <ExternalLink className="w-3 h-3 inline shrink-0 translate-y-[1px] opacity-75" />
        </a>
      );
    } else if (match[3]) {
      const inner = match[3];
      nodes.push(
        <strong key={`${keyPrefix}-b-${idx++}`} className="font-semibold text-slate-900">
          {depth < 2 && inner.includes('](')
            ? renderInlineMarkdown(inner, `${keyPrefix}-b-${idx}`, depth + 1)
            : inner}
        </strong>
      );
    } else if (match[4]) {
      nodes.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 font-mono text-[11px]"
        >
          {match[4]}
        </code>
      );
    } else if (match[5]) {
      nodes.push(
        <em key={`${keyPrefix}-i-${idx++}`} className="italic text-slate-700">
          {match[5]}
        </em>
      );
    }

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    nodes.push(line.slice(lastIndex));
  }

  return nodes;
}

const MarkdownBlocks: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const elements: React.ReactNode[] = [];
  let bullets: string[] = [];

  const flushBullets = (key: string) => {
    if (bullets.length === 0) return;
    elements.push(
      <ul key={key} className="space-y-1 pl-4 list-disc marker:text-teal-500">
        {bullets.map((b, i) => (
          <li key={i} className="leading-relaxed">
            {renderInlineMarkdown(b, `${key}-${i}`)}
          </li>
        ))}
      </ul>
    );
    bullets = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushBullets(`ul-${idx}`);
      return;
    }

    const bulletMatch = line.match(/^(?:[-*•])\s+(.+)$/);
    if (bulletMatch) {
      bullets.push(bulletMatch[1]);
      return;
    }

    flushBullets(`ul-b-${idx}`);

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      elements.push(
        <h5
          key={`h-${idx}`}
          className="text-xs font-bold uppercase tracking-wider text-teal-800 pt-1.5"
        >
          {headingMatch[1].replace(/\*\*/g, '')}
        </h5>
      );
      return;
    }

    elements.push(
      <p key={`p-${idx}`} className="leading-relaxed">
        {renderInlineMarkdown(line, `p-${idx}`)}
      </p>
    );
  });

  flushBullets('ul-end');

  return <div className="space-y-1.5 break-words">{elements}</div>;
};

/* ============================================================================
 * RELEVANT DOCUMENTS PANEL (Admin Upload / Rename / Delete + Family View / Download)
 * ========================================================================== */

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDocVisualMeta(doc: CandidateDocument): {
  ext: string;
  chipClass: string;
  icon: React.ReactNode;
} {
  const mime = (doc.mimeType || '').toLowerCase();
  const extMatch = (doc.name || '').match(/\.([a-zA-Z0-9]{1,6})$/);
  const ext = (extMatch?.[1] || '').toUpperCase();

  if (mime === 'application/pdf' || ext === 'PDF') {
    return {
      ext: 'PDF',
      chipClass: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: <FileText className="w-4 h-4 text-rose-600 shrink-0" />,
    };
  }
  if (mime.startsWith('image/') || ['JPG', 'JPEG', 'PNG', 'WEBP', 'GIF'].includes(ext)) {
    return {
      ext: ext || 'IMG',
      chipClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      icon: <ImageIcon className="w-4 h-4 text-indigo-600 shrink-0" />,
    };
  }
  if (
    mime.includes('spreadsheet') ||
    mime.includes('excel') ||
    mime === 'text/csv' ||
    ['XLS', 'XLSX', 'CSV'].includes(ext)
  ) {
    return {
      ext: ext || 'SHEET',
      chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />,
    };
  }
  return {
    ext: ext || 'DOC',
    chipClass: 'bg-teal-50 text-teal-700 border-teal-200',
    icon: <FileText className="w-4 h-4 text-teal-600 shrink-0" />,
  };
}

interface RelevantDocsPanelProps {
  docs: CandidateDocument[];
  isAdmin: boolean;
  uploadingDoc?: boolean;
  docLabelDraft?: string;
  onDocLabelDraftChange?: (val: string) => void;
  onTriggerUpload?: () => void;
  renamingDocId?: string | null;
  renameDocValue?: string;
  busyDocId?: string | null;
  onStartRename?: (doc: CandidateDocument) => void;
  onRenameValueChange?: (val: string) => void;
  onCancelRename?: () => void;
  onConfirmRename?: (docId: string) => void;
  onDeleteDoc?: (doc: CandidateDocument) => void;
}

const RelevantDocsPanel: React.FC<RelevantDocsPanelProps> = ({
  docs,
  isAdmin,
  uploadingDoc = false,
  docLabelDraft = '',
  onDocLabelDraftChange,
  onTriggerUpload,
  renamingDocId,
  renameDocValue = '',
  busyDocId,
  onStartRename,
  onRenameValueChange,
  onCancelRename,
  onConfirmRename,
  onDeleteDoc,
}) => {
  if (!isAdmin && docs.length === 0) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
          <Paperclip className="w-3.5 h-3.5 text-teal-600" />
          Relevant Documents ({docs.length})
        </span>
        {isAdmin && (
          <span className="text-[11px] text-slate-400">
            PDF, Images, Word, Excel, TXT (max 4.5 MB)
          </span>
        )}
      </div>

      {/* Admin quick upload bar */}
      {isAdmin && onTriggerUpload && (
        <div className="flex items-center gap-2 flex-wrap">
          <input
            type="text"
            value={docLabelDraft}
            onChange={(e) => onDocLabelDraftChange?.(e.target.value)}
            placeholder="Optional doc title (e.g. Official IMD Result PDF)"
            className="flex-1 min-w-[180px] rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-base sm:text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-500"
          />
          <button
            type="button"
            onClick={onTriggerUpload}
            disabled={uploadingDoc}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 disabled:opacity-60 cursor-pointer shrink-0 shadow-2xs"
          >
            {uploadingDoc ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Upload className="w-3.5 h-3.5" />
            )}
            {uploadingDoc ? 'Uploading...' : 'Add File(s)'}
          </button>
        </div>
      )}

      {docs.length === 0 ? (
        <p className="text-xs text-slate-500">
          No documents attached yet. Upload result PDFs, salary slips, screenshots, or certificates
          so family members can view them here.
        </p>
      ) : (
        <div className="space-y-2">
          {docs.map((doc) => {
            const visual = getDocVisualMeta(doc);
            const viewUrl = `/api/docs/${encodeURIComponent(doc.id)}`;
            const downloadUrl = `${viewUrl}?download=1`;
            const isRenaming = isAdmin && renamingDocId === doc.id;
            const isBusy = busyDocId === doc.id;
            const sizeStr = formatFileSize(doc.size);

            return (
              <div
                key={doc.id}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 flex items-center justify-between gap-2.5 flex-wrap sm:flex-nowrap shadow-2xs"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${visual.chipClass}`}
                  >
                    {visual.icon}
                  </span>

                  <div className="min-w-0 flex-1">
                    {isRenaming ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={renameDocValue}
                          onChange={(e) => onRenameValueChange?.(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              onConfirmRename?.(doc.id);
                            } else if (e.key === 'Escape') {
                              onCancelRename?.();
                            }
                          }}
                          autoFocus
                          className="flex-1 min-w-0 rounded-lg border border-teal-400 bg-white px-2 py-1 text-base sm:text-xs text-slate-900 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => onConfirmRename?.(doc.id)}
                          disabled={isBusy}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          aria-label="Save document title"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => onCancelRename?.()}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                          aria-label="Cancel rename"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <a
                          href={viewUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs sm:text-sm font-semibold text-slate-900 hover:text-teal-700 hover:underline block truncate"
                          title={doc.label || doc.name}
                        >
                          {doc.label || doc.name}
                        </a>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.2 rounded font-bold text-[10px] border ${visual.chipClass}`}
                          >
                            {visual.ext}
                          </span>
                          {sizeStr && <span>{sizeStr}</span>}
                          {doc.label && doc.label !== doc.name && (
                            <span className="truncate max-w-[160px] text-slate-400">
                              • {doc.name}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                </div>

                {!isRenaming && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <a
                      href={viewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-50 border border-teal-200 text-teal-800 text-xs font-semibold hover:bg-teal-100 transition-colors"
                    >
                      <span>View</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={downloadUrl}
                      download={doc.name}
                      title="Download document"
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </a>
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          onClick={() => onStartRename?.(doc)}
                          disabled={isBusy}
                          title="Rename title"
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-indigo-700 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDoc?.(doc)}
                          disabled={isBusy}
                          title="Remove document"
                          className="p-1.5 rounded-lg border border-rose-200 bg-rose-50/70 text-rose-600 hover:bg-rose-100 cursor-pointer"
                        >
                          {isBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
