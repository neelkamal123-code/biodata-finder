import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Search,
  ExternalLink,
  Check,
  Copy,
  Pin,
  Trash2,
  Loader2,
  User,
  Briefcase,
  Users,
  MapPin,
  Phone,
  Clock,
  FileText,
  Sparkles,
  Edit3,
  Save,
  ChevronDown,
  ChevronUp,
  Info,
  RefreshCw,
  Lock,
  Unlock,
  Camera,
  Image as ImageIcon,
  Share2,
  FileDown,
  Download,
  AlertTriangle,
} from 'lucide-react';
import { api, compressImageFile } from '../api';
import type {
  BiodataRecord,
  FamilyBiodata,
  ForPerson,
  PlatformKey,
  ProfileLinks,
  SmartQueriesResponse,
  TrackingStatus,
} from '../types';
import { findFlaggedGotras, splitTextByFlaggedGotras } from '../utils/gotraFlags';
import {
  FOR_PERSON_OPTIONS,
  ForPersonBadge,
  ForPersonSelect,
  PLATFORM_META,
  PlatformIcon,
  STATUS_OPTIONS,
  STATUS_STYLES,
  StatusPill,
  StatusSelect,
} from './PlatformIcons';
import {
  buildGroomWhatsAppText,
  downloadPhotoFile,
  openWhatsAppDirect,
  shareOrDownloadGroomPdf,
  shareOrDownloadGroomText,
  shareOrDownloadGroomWord,
  sharePhotoFiles,
} from '../utils/biodataExport';
import { AiSummarySection } from './AiSummarySection';
import { ExternalSummarySection } from './ExternalSummarySection';

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m5.81 13.99c-.25.7-1.44 1.34-1.99 1.42-.51.08-1.16.11-1.87-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.31-5.09-4.51-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.2 1.04-2.5.27-.3.6-.37.8-.37h.58c.19 0 .44-.07.69.52.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.65-.08.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.12.08.72-.17 1.42z" />
  </svg>
);

export type DrawerTab = 'biodata' | 'profiles' | 'finder' | 'notes';

interface DetailDrawerProps {
  record: BiodataRecord | null;
  isAdmin: boolean;
  familyProfiles?: FamilyBiodata[];
  initialTab?: DrawerTab;
  onClose: () => void;
  onUpdated: (record: BiodataRecord, toastMsg?: string) => void;
  onDeleted: (id: string) => void;
  onToast: (msg: string) => void;
}

const PLATFORMS: PlatformKey[] = ['linkedin', 'facebook', 'instagram', 'google'];

export const DetailDrawer: React.FC<DetailDrawerProps> = ({
  record,
  isAdmin,
  familyProfiles,
  initialTab = 'biodata',
  onClose,
  onUpdated,
  onDeleted,
  onToast,
}) => {
  const [tab, setTab] = useState<DrawerTab>(initialTab);
  const [smartQueries, setSmartQueries] = useState<SmartQueriesResponse | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState<string | null>(null);

  const [profileInputs, setProfileInputs] = useState<ProfileLinks>({
    linkedin: '',
    facebook: '',
    instagram: '',
    google: '',
  });
  const [savingProfiles, setSavingProfiles] = useState(false);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [notesInput, setNotesInput] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [editingBiodata, setEditingBiodata] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [bioForm, setBioForm] = useState<Partial<BiodataRecord>>({});
  const [savingBio, setSavingBio] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const openLightbox = (url: string) => {
    setLightboxUrl(url);
    if (window.history.state?.__bpNav !== 'lightbox') {
      window.history.pushState({ __bpNav: 'lightbox' }, '');
    }
  };

  const closeLightbox = () => {
    setLightboxUrl(null);
    if (window.history.state?.__bpNav === 'lightbox') {
      window.history.back();
    }
  };

  useEffect(() => {
    if (!lightboxUrl) return;
    const onPopState = (e: PopStateEvent) => {
      if (e.state?.__bpNav !== 'lightbox') {
        setLightboxUrl(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lightboxUrl]);

  useEffect(() => {
    // Viewers never access the Admin-only Profile Finder tab
    if (!isAdmin && initialTab === 'finder') {
      setTab('biodata');
    } else {
      setTab(initialTab);
    }
  }, [initialTab, record?.id, isAdmin]);

  useEffect(() => {
    setSearchMessage(null);
    setEditingBiodata(false);
    setConfirmDeleteOpen(false);
    setDeleting(false);
    setShowRawText(false);
    setLightboxUrl(null);
  }, [record?.id, isAdmin]);

  useEffect(() => {
    if (!record) return;
    setProfileInputs({
      linkedin: record.profiles?.linkedin || '',
      facebook: record.profiles?.facebook || '',
      instagram: record.profiles?.instagram || '',
      google: record.profiles?.google || '',
    });
    setNotesInput(record.notes || '');
    if (!editingBiodata) {
      setBioForm({
        name: record.name,
        forPerson: record.forPerson || 'Both',
        gender: record.gender || 'Male',
        dob: record.dob,
        pob: record.pob,
        tob: record.tob,
        height: record.height,
        maritalStatus: record.maritalStatus,
        education: record.education,
        workExperience: record.workExperience,
        salary: record.salary || '',
        father: record.father,
        mother: record.mother,
        sibling: record.sibling,
        preference: record.preference,
        gotrasToAvoid: record.gotrasToAvoid,
        address: record.address,
        mobile: record.mobile,
        moreInfo: record.moreInfo || '',
      });
    }
  }, [record, editingBiodata]);

  useEffect(() => {
    if (!record || !isAdmin) {
      setSmartQueries(null);
      return;
    }
    let cancelled = false;
    api
      .getSmartQueries(record.id)
      .then((res) => {
        if (!cancelled) setSmartQueries(res);
      })
      .catch(() => {
        if (!cancelled) setSmartQueries(null);
      });
    return () => {
      cancelled = true;
    };
  }, [
    record?.id,
    record?.name,
    record?.pob,
    record?.address,
    record?.education,
    record?.workExperience,
    isAdmin,
  ]);

  if (!record) return null;

  const copyText = (text: string, key: string, toastMsg?: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    if (toastMsg) onToast(toastMsg);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleShareNative = async () => {
    const text = buildGroomWhatsAppText(record);
    // Use native mobile share sheet when supported (great on phones!)
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Biodata - ${record.name}`,
          text,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
        // fall through to clipboard copy if share failed
      }
    }
    copyText(text, 'wa', 'Biodata copied — ready to share');
  };

  const handleCopyWhatsApp = () => {
    copyText(buildGroomWhatsAppText(record), 'wa', 'Biodata copied — ready to paste in WhatsApp');
  };

  const handleAutoSearch = async () => {
    if (!isAdmin) return;
    setSearching(true);
    setSearchMessage(null);
    try {
      const res = await api.searchProfiles(record.id);
      setSmartQueries(res.smartQueries);
      setSearchMessage(res.note);
      onUpdated(res.record);
    } catch (err) {
      setSearchMessage(err instanceof Error ? err.message : 'Search failed');
    } finally {
      setSearching(false);
    }
  };

  const handleSaveProfiles = async (
    override?: Partial<ProfileLinks>,
    toast = 'Profile links saved'
  ) => {
    if (!isAdmin) return;
    setSavingProfiles(true);
    const nextProfiles = { ...profileInputs, ...(override || {}) };
    setProfileInputs(nextProfiles);
    try {
      const res = await api.updateBiodata(record.id, { profiles: nextProfiles });
      onUpdated(res.record, toast);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save profile links');
    } finally {
      setSavingProfiles(false);
    }
  };

  const handlePinCandidate = async (platform: PlatformKey, url: string) => {
    await handleSaveProfiles(
      { [platform]: url },
      `Pinned ${PLATFORM_META[platform].label} link`
    );
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !isAdmin) return;
    setUploadingPhoto(true);
    try {
      let latest = record;
      for (const file of files) {
        const compressed = await compressImageFile(file);
        const res = await api.uploadPhoto(record.id, compressed);
        latest = res.record;
      }
      onUpdated(
        latest,
        `Uploaded ${files.length} photo${files.length === 1 ? '' : 's'}`
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!isAdmin) return;
    if (!window.confirm('Delete this photo?')) return;
    try {
      const res = await api.deletePhoto(record.id, photoId);
      onUpdated(res.record, 'Photo removed');
    } catch {
      onToast('Could not remove photo');
    }
  };

  const handleStatusChange = async (status: TrackingStatus) => {
    if (!isAdmin) return;
    try {
      const res = await api.updateBiodata(record.id, { status });
      onUpdated(res.record, `Status updated to ${status}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleForPersonChange = async (forPerson: ForPerson) => {
    if (!isAdmin) return;
    try {
      const res = await api.updateBiodata(record.id, { forPerson });
      onUpdated(res.record, `Tagged for ${forPerson}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update profile tag');
    }
  };

  const handleSaveNotes = async () => {
    if (!isAdmin) return;
    setSavingNotes(true);
    try {
      const res = await api.updateBiodata(record.id, { notes: notesInput });
      onUpdated(res.record, 'Notes saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSavingNotes(false);
    }
  };

  const handleSaveBio = async () => {
    if (!isAdmin) return;
    setSavingBio(true);
    try {
      const res = await api.updateBiodata(record.id, bioForm);
      setEditingBiodata(false);
      onUpdated(
        res.record,
        res.record.aiSummary
          ? 'Biodata updated — tap Regenerate on AI Summary to refresh it'
          : 'Biodata updated'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update biodata');
    } finally {
      setSavingBio(false);
    }
  };

  const handleReparse = async (useAi = false) => {
    if (!isAdmin) return;
    setSavingBio(true);
    try {
      const res = await api.reparseBiodata(record.id, useAi);
      onUpdated(
        res.record,
        res.aiUsed ? 'Re-parsed fields using Gemini AI' : 'Re-parsed fields from raw text'
      );
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Re-parse failed');
    } finally {
      setSavingBio(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isAdmin) return;
    setDeleting(true);
    try {
      await api.deleteBiodata(record.id);
      setConfirmDeleteOpen(false);
      onDeleted(record.id);
    } catch {
      onToast('Could not delete profile. Please try again.');
      setDeleting(false);
    }
  };

  const photos = record.photos || [];
  const firstPhoto = photos[0] || null;
  const flaggedGotras = findFlaggedGotras(record.gotrasToAvoid, familyProfiles);
  const savedPlatforms = PLATFORMS.filter((p) => Boolean(record.profiles?.[p]));
  const totalCandidates = isAdmin
    ? PLATFORMS.reduce((sum, p) => sum + (record.discoveredCandidates?.[p]?.length || 0), 0)
    : 0;
  const firstPhoneDigits = (record.mobile || '').match(/(?:\+91)?[6-9]\d{9}/)?.[0];

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/60 backdrop-blur-[1px]">
      <div className="hidden sm:block flex-1" onClick={onClose} />
      <aside className="relative w-full sm:max-w-2xl bg-white h-[100dvh] shadow-2xl border-l border-slate-200 flex flex-col">
        {/* Drawer Header */}
        <div className="px-4 sm:px-6 pt-4 pb-3 border-b border-slate-200 bg-slate-50/90 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-slate-900 leading-snug">
                {record.name}
              </h2>
              {record.age !== null && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-800">
                  {record.age} yrs
                </span>
              )}
              {record.height && (
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-200/80 text-slate-800">
                  {record.height}
                </span>
              )}
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 hover:text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition-colors cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5" strokeWidth={2.25} />
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 mt-2">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              {isAdmin ? (
                <>
                  <StatusSelect value={record.status} onChange={handleStatusChange} compact />
                  <ForPersonSelect
                    value={record.forPerson || 'Both'}
                    onChange={handleForPersonChange}
                  />
                </>
              ) : (
                <>
                  <StatusPill value={record.status} />
                  <ForPersonBadge value={record.forPerson} />
                </>
              )}
              {flaggedGotras.length > 0 && (
                <span
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300"
                  title="Matches family gotra to avoid"
                >
                  <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                  Same Gotra: {flaggedGotras.join(', ')}
                </span>
              )}
            </div>

            {firstPhoto && (
              <div
                onContextMenu={(e) => e.preventDefault()}
                className="w-8 h-8 rounded-full overflow-hidden border border-slate-200 bg-slate-100 shrink-0 select-none pointer-events-none shadow-2xs"
                style={{ WebkitTouchCallout: 'none', WebkitUserSelect: 'none' }}
                aria-hidden="true"
              >
                <img
                  src={`/api/photos/${encodeURIComponent(firstPhoto.id)}`}
                  alt=""
                  draggable={false}
                  className="w-full h-full object-cover pointer-events-none select-none"
                />
              </div>
            )}
          </div>

          {/* Tabs: 3 clean tabs for Viewers, 4 tabs (+ dedicated Profile Finder) for Admin */}
          <div className={`grid gap-1 mt-4 -mb-3 ${isAdmin ? 'grid-cols-4' : 'grid-cols-3'}`}>
            <TabButton
              active={tab === 'biodata'}
              onClick={() => setTab('biodata')}
              icon={<User className="w-4 h-4 shrink-0" />}
              label="Biodata"
            />
            <TabButton
              active={tab === 'profiles'}
              onClick={() => setTab('profiles')}
              icon={<ImageIcon className="w-4 h-4 shrink-0" />}
              label="Photos"
              badge={
                photos.length + savedPlatforms.length > 0
                  ? String(photos.length + savedPlatforms.length)
                  : undefined
              }
            />
            {isAdmin && (
              <TabButton
                active={tab === 'finder'}
                onClick={() => setTab('finder')}
                icon={<Search className="w-4 h-4 shrink-0" />}
                label="Finder"
                badge={totalCandidates > 0 ? String(totalCandidates) : undefined}
              />
            )}
            <TabButton
              active={tab === 'notes'}
              onClick={() => setTab('notes')}
              icon={<Clock className="w-4 h-4 shrink-0" />}
              label="Notes"
              badge={record.notes ? '•' : undefined}
            />
          </div>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 pb-[max(2rem,env(safe-area-inset-bottom))] space-y-5">
          {/* TAB 1: FULL BIODATA */}
          {tab === 'biodata' && (
            <div className="space-y-4">
              {editingBiodata && isAdmin ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
                    <span className="text-xs font-bold text-amber-900">Editing Biodata</span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setEditingBiodata(false)}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 hover:bg-white cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={handleSaveBio}
                        disabled={savingBio}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                      >
                        {savingBio ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Save Changes
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Profile Intended For
                      </label>
                      <select
                        value={(bioForm.forPerson as ForPerson) || 'Both'}
                        onChange={(e) =>
                          setBioForm((f) => ({ ...f, forPerson: e.target.value as ForPerson }))
                        }
                        className="w-full rounded-xl border border-slate-300 px-3 py-2.5 sm:py-2 text-base sm:text-sm text-slate-800 bg-white focus:outline-none focus:border-indigo-500"
                      >
                        {FOR_PERSON_OPTIONS.map((p) => (
                          <option key={p} value={p}>
                            {p === 'Both' ? 'Shweta & Suchita (Both)' : `For ${p}`}
                          </option>
                        ))}
                      </select>
                    </div>
                    {(
                      [
                        ['name', 'Name', true],
                        ['gender', 'Gender', false],
                        ['dob', 'D.O.B.', false],
                        ['pob', 'Place of Birth', false],
                        ['tob', 'Time of Birth', false],
                        ['height', 'Height', false],
                        ['maritalStatus', 'Marital Status', false],
                        ['education', 'Education', true],
                        ['workExperience', 'Work Experience', true],
                        ['salary', 'Salary / Package', true],
                        ['father', 'Father', true],
                        ['mother', 'Mother', true],
                        ['sibling', 'Siblings', true],
                        ['preference', 'Preference', true],
                        ['gotrasToAvoid', 'Gotras to Avoid', true],
                        ['address', 'Address', true],
                        ['mobile', 'Mobile No.', true],
                      ] as const
                    ).map(([key, label, full]) => (
                      <div key={key} className={full ? 'sm:col-span-2' : ''}>
                        <label className="block text-xs font-medium text-slate-600 mb-1">
                          {label}
                        </label>
                        <input
                          type="text"
                          value={(bioForm[key] as string) || ''}
                          onChange={(e) => setBioForm((f) => ({ ...f, [key]: e.target.value }))}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    ))}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        More Info (Extra Details)
                      </label>
                      <textarea
                        rows={3}
                        value={bioForm.moreInfo || ''}
                        onChange={(e) => setBioForm((f) => ({ ...f, moreInfo: e.target.value }))}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 sm:py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <AiSummarySection
                    record={record}
                    isAdmin={isAdmin}
                    familyProfiles={familyProfiles}
                    onUpdated={onUpdated}
                    onToast={onToast}
                  />

                  <ExternalSummarySection
                    record={record}
                    isAdmin={isAdmin}
                    onUpdated={onUpdated}
                    onToast={onToast}
                  />

                  <InfoSection
                    title="Personal Details"
                    icon={<User className="w-4 h-4 text-indigo-600" />}
                  >
                    <InfoRow label="Gender" value={record.gender || 'Male'} />
                    <InfoRow
                      label="Date of Birth"
                      value={
                        record.dob
                          ? `${record.dob}${record.age !== null ? ` (${record.age} yrs)` : ''}`
                          : ''
                      }
                    />
                    <InfoRow
                      label="Birth Place & Time"
                      value={[record.pob, record.tob].filter(Boolean).join(' • ')}
                    />
                    <InfoRow label="Height" value={record.height} />
                    <InfoRow label="Marital Status" value={record.maritalStatus} />
                  </InfoSection>

                  <InfoSection
                    title="Education & Career"
                    icon={<Briefcase className="w-4 h-4 text-indigo-600" />}
                  >
                    <InfoRow label="Education" value={record.education} full />
                    <InfoRow label="Work / Job" value={record.workExperience} full />
                    {record.salary && (
                      <InfoRow label="Salary / Package" value={record.salary} full />
                    )}
                  </InfoSection>

                  <InfoSection
                    title="Family & Gotras"
                    icon={<Users className="w-4 h-4 text-indigo-600" />}
                  >
                    <InfoRow label="Father" value={record.father} full />
                    <InfoRow label="Mother" value={record.mother} full />
                    <InfoRow label="Siblings" value={record.sibling} full />
                    <InfoRow label="Preference" value={record.preference} full />
                    <GotrasInfoRow
                      value={record.gotrasToAvoid}
                      familyProfiles={familyProfiles}
                    />
                  </InfoSection>

                  <InfoSection
                    title="Address & Contact"
                    icon={<MapPin className="w-4 h-4 text-indigo-600" />}
                  >
                    <InfoRow label="Address" value={record.address} full />
                    <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
                      <div>
                        <span className="block text-xs font-medium text-slate-400">
                          Contact Number
                        </span>
                        <span className="text-base font-semibold text-slate-900 flex items-center gap-1.5 mt-0.5">
                          <Phone className="w-4 h-4 text-slate-400 shrink-0" />
                          {record.mobile || '—'}
                        </span>
                      </div>
                      {record.mobile && (
                        <div className="flex items-center gap-2">
                          {firstPhoneDigits && (
                            <a
                              href={`tel:${firstPhoneDigits}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                            >
                              <Phone className="w-3.5 h-3.5" /> Call
                            </a>
                          )}
                          <button
                            onClick={() => copyText(record.mobile, 'mobile', 'Contact copied')}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {copiedKey === 'mobile' ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" /> Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> Copy
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>
                  </InfoSection>

                  {record.moreInfo && (
                    <InfoSection
                      title="More Info"
                      icon={<Info className="w-4 h-4 text-indigo-600" />}
                    >
                      <div className="sm:col-span-2 space-y-2">
                        {record.moreInfo
                          .split('\n')
                          .filter(Boolean)
                          .map((line, idx) => (
                            <div
                              key={idx}
                              className="text-sm text-slate-800 bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2"
                            >
                              {line}
                            </div>
                          ))}
                      </div>
                    </InfoSection>
                  )}

                  {/* Original Raw Text (collapsible) */}
                  {record.rawText && (
                    <div className="rounded-2xl border border-slate-200 overflow-hidden">
                      <button
                        onClick={() => setShowRawText((s) => !s)}
                        className="w-full px-4 py-3 bg-slate-50 flex items-center justify-between text-xs font-semibold text-slate-600 hover:bg-slate-100/70 cursor-pointer"
                      >
                        <span className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-slate-400" />
                          Original Text Message
                        </span>
                        {showRawText ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>
                      {showRawText && (
                        <div className="p-4 bg-white border-t border-slate-200">
                          <pre className="text-xs text-slate-700 whitespace-pre-wrap font-mono leading-relaxed">
                            {record.rawText}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Share & Export Bar — AT THE BOTTOM (symmetrical 2x3 / 3x2 grid; opens native Share Tray on mobile; no online links included!) */}
                  <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/50 p-4 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-indigo-900 flex items-center gap-1.5">
                      <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                      Share This Biodata
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        onClick={handleShareNative}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer shadow-2xs"
                      >
                        <Share2 className="w-4 h-4" />
                        Share
                      </button>
                      <button
                        onClick={() => openWhatsAppDirect(buildGroomWhatsAppText(record))}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-semibold hover:bg-[#1fb858] cursor-pointer shadow-2xs"
                      >
                        <WhatsAppIcon className="w-4 h-4" />
                        WhatsApp
                      </button>
                      <button
                        onClick={handleCopyWhatsApp}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        {copiedKey === 'wa' ? (
                          <Check className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Copy className="w-4 h-4 text-emerald-600" />
                        )}
                        {copiedKey === 'wa' ? 'Copied!' : 'Copy Text'}
                      </button>
                      <button
                        onClick={async () => {
                          const res = await shareOrDownloadGroomPdf(record);
                          if (res === 'downloaded') onToast(`Saved PDF for ${record.name}`);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-indigo-200 bg-white text-indigo-700 text-xs font-semibold hover:bg-indigo-50 cursor-pointer"
                      >
                        <FileDown className="w-4 h-4" />
                        Share PDF
                      </button>
                      <button
                        onClick={async () => {
                          const res = await shareOrDownloadGroomWord(record);
                          if (res === 'downloaded') onToast(`Saved Word file for ${record.name}`);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        <FileDown className="w-4 h-4 text-blue-600" />
                        Word (.doc)
                      </button>
                      <button
                        onClick={async () => {
                          const res = await shareOrDownloadGroomText(record);
                          if (res === 'downloaded') onToast(`Saved text file for ${record.name}`);
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-slate-600" />
                        TXT
                      </button>
                    </div>
                  </div>

                  {/* ADMIN-ONLY Actions (Edit, Re-parse, Delete with explicit in-app confirmation!) */}
                  {isAdmin && (
                    <div className="pt-3 border-t border-slate-200/80 space-y-3">
                      <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        Admin Controls
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            onClick={() => setEditingBiodata(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" /> Edit Biodata
                          </button>
                          {record.rawText && (
                            <>
                              <button
                                onClick={() => handleReparse(true)}
                                disabled={savingBio}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold hover:from-indigo-700 hover:to-violet-700 disabled:opacity-60 cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                AI Re-parse
                              </button>
                              <button
                                onClick={() => handleReparse(false)}
                                disabled={savingBio}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 ${savingBio ? 'animate-spin' : ''}`}
                                />
                                Re-parse
                              </button>
                            </>
                          )}
                        </div>
                        <button
                          onClick={() => setConfirmDeleteOpen(true)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete Profile
                        </button>
                      </div>

                      {confirmDeleteOpen && (
                        <div className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-4 space-y-3">
                          <p className="text-sm font-semibold text-rose-800">
                            Delete &quot;{record.name}&quot; permanently?
                          </p>
                          <p className="text-xs text-rose-700">
                            This will remove the biodata and uploaded photos from the website and sync the deletion to Google Sheet.
                          </p>
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => setConfirmDeleteOpen(false)}
                              disabled={deleting}
                              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              onClick={handleConfirmDelete}
                              disabled={deleting}
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer disabled:opacity-60"
                            >
                              {deleting ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              {deleting ? 'Deleting...' : 'Yes, Delete'}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: PROFILES & PHOTOS */}
          {tab === 'profiles' && (
            <div className="space-y-6">
              {/* PHOTOS GALLERY SECTION */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <Camera className="w-4 h-4 text-indigo-500" />
                    Photos ({photos.length})
                  </h3>

                  {isAdmin && (
                    <>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        multiple
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploadingPhoto}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer shadow-xs"
                      >
                        {uploadingPhoto ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        {uploadingPhoto ? 'Uploading...' : 'Upload Photos'}
                      </button>
                    </>
                  )}
                </div>

                {photos.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center">
                    <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                    <p className="text-sm text-slate-500">No photos uploaded yet.</p>
                    {isAdmin && (
                      <p className="text-xs text-slate-400 mt-1">
                        Tap &quot;Upload Photos&quot; above to add photos from your phone or computer.
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {photos.map((ph, idx) => {
                      const src = `/api/photos/${encodeURIComponent(ph.id)}`;
                      const slug = record.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
                      return (
                        <div
                          key={ph.id}
                          className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex flex-col"
                        >
                          <div
                            onClick={() => openLightbox(src)}
                            onContextMenu={(e) => {
                              if (!isAdmin) e.preventDefault();
                            }}
                            className="relative aspect-[4/5] cursor-zoom-in select-none"
                            style={!isAdmin ? { WebkitTouchCallout: 'none' } : undefined}
                          >
                            <img
                              src={src}
                              alt={ph.caption || record.name}
                              draggable={isAdmin}
                              className={`w-full h-full object-cover ${
                                !isAdmin ? 'pointer-events-none select-none' : ''
                              }`}
                            />
                          </div>
                          {isAdmin && (
                            <div className="p-2 bg-white border-t border-slate-200 flex items-center justify-between gap-1">
                              <div className="flex items-center gap-1">
                                <button
                                  onClick={async () => {
                                    const r = await sharePhotoFiles(
                                      [{ url: src, filename: `${slug}-photo-${idx + 1}.jpg` }],
                                      `${record.name} Photo`
                                    );
                                    if (r === 'downloaded') onToast('Photo saved');
                                  }}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold cursor-pointer"
                                >
                                  <Share2 className="w-3.5 h-3.5" /> Share
                                </button>
                                <button
                                  onClick={async () => {
                                    await downloadPhotoFile(src, `${slug}-photo-${idx + 1}.jpg`);
                                    onToast('Photo downloaded');
                                  }}
                                  title="Download photo"
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <button
                                onClick={() => handleDeletePhoto(ph.id)}
                                title="Remove photo"
                                className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ONLINE PROFILES — VIEWER VIEW (LinkedIn is plain non-clickable text; FB/Insta/Google clickable) */}
              {!isAdmin && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Online Profiles
                  </h3>
                  {savedPlatforms.length === 0 ? (
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 text-center text-sm text-slate-500">
                      No social profile links added yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {savedPlatforms.map((platform) => {
                        const meta = PLATFORM_META[platform];
                        const url = record.profiles[platform];

                        // LinkedIn is strictly non-clickable / non-redirecting for Viewers
                        if (platform === 'linkedin') {
                          return (
                            <div
                              key={platform}
                              className="flex items-start gap-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/80 sm:col-span-2"
                            >
                              <span
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.activeClass}`}
                              >
                                <PlatformIcon platform={platform} className="w-5 h-5" />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-slate-900">
                                  LinkedIn URL
                                </div>
                                <div className="text-xs sm:text-sm text-slate-700 break-all mt-0.5 select-all">
                                  {url}
                                </div>
                              </div>
                            </div>
                          );
                        }

                        // Facebook, Instagram, Google remain clickable for Viewers
                        return (
                          <a
                            key={platform}
                            href={url.startsWith('http') ? url : `https://${url}`}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-3 p-3.5 rounded-2xl border border-slate-200 bg-white hover:border-indigo-300 shadow-2xs transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${meta.activeClass}`}
                              >
                                <PlatformIcon platform={platform} className="w-5 h-5" />
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-slate-900">
                                  Open {meta.label}
                                </div>
                                <div className="text-xs text-slate-500 truncate">{url}</div>
                              </div>
                            </div>
                            <ExternalLink className="w-4 h-4 text-slate-400 shrink-0" />
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* ONLINE PROFILES — ADMIN VIEW (Profile Finder + Editable Links + Smart Launchers) */}
              {isAdmin && (
                <>
                  {/* Saved Profile URLs (Admin can also edit here or in Finder tab) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Confirmed Profile Links
                      </h3>
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setTab('finder')}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline cursor-pointer"
                        >
                          <Search className="w-3.5 h-3.5" /> Open Finder
                        </button>
                        <button
                          onClick={() => handleSaveProfiles()}
                          disabled={savingProfiles}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          {savingProfiles ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Save className="w-3.5 h-3.5" />
                          )}
                          Save
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {PLATFORMS.map((platform) => {
                        const meta = PLATFORM_META[platform];
                        const val = profileInputs[platform];
                        return (
                          <div key={platform} className="flex items-center gap-2">
                            <div
                              className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                                val ? meta.activeClass : meta.inactiveClass
                              }`}
                            >
                              <PlatformIcon platform={platform} className="w-4 h-4" />
                            </div>
                            <input
                              type="url"
                              value={val}
                              onChange={(e) =>
                                setProfileInputs((p) => ({ ...p, [platform]: e.target.value }))
                              }
                              onBlur={() => {
                                if (val !== (record.profiles?.[platform] || '')) {
                                  handleSaveProfiles();
                                }
                              }}
                              placeholder={`${meta.label}: ${meta.placeholder}`}
                              className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base sm:text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400"
                            />
                            {val && (
                              <a
                                href={val.startsWith('http') ? val : `https://${val}`}
                                target="_blank"
                                rel="noreferrer"
                                className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:text-indigo-600"
                              >
                                <ExternalLink className="w-4 h-4" />
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* TAB 3 (ADMIN ONLY): DEDICATED PROFILE FINDER & 1-CLICK PORTAL SEARCH */}
          {tab === 'finder' && isAdmin && (
            <div className="space-y-5">
              {/* Auto-Search Card */}
              <div className="rounded-2xl border border-indigo-200 bg-gradient-to-br from-indigo-50/80 to-white p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-indigo-600" />
                      Auto-Search Online Profiles
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Automatically searches LinkedIn, Facebook, Instagram &amp; Google using name, career, and city.
                    </p>
                  </div>
                  <button
                    onClick={handleAutoSearch}
                    disabled={searching}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 cursor-pointer shrink-0 shadow-xs"
                  >
                    {searching ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Search className="w-3.5 h-3.5" />
                    )}
                    {searching ? 'Searching...' : 'Auto-Find Profiles'}
                  </button>
                </div>

                {searchMessage && (
                  <p className="text-xs text-indigo-800 bg-indigo-100/70 rounded-xl px-3 py-2">
                    {searchMessage}
                  </p>
                )}

                {smartQueries?.context && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                    <span className="font-semibold text-slate-600">Signals:</span>
                    {smartQueries.context.cleanName && (
                      <span className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-700">
                        {smartQueries.context.cleanName}
                      </span>
                    )}
                    {smartQueries.context.careerTokens.slice(0, 4).map((t) => (
                      <span
                        key={t}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600"
                      >
                        {t}
                      </span>
                    ))}
                    {smartQueries.context.cityHints.slice(0, 3).map((c) => (
                      <span
                        key={c}
                        className="px-2 py-0.5 rounded-md bg-white border border-slate-200 text-slate-600"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* 1-Click Search on Different Portals */}
              {smartQueries && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      1-Click Search on Portals
                    </h3>
                    <button
                      onClick={() => {
                        PLATFORMS.forEach((p) => {
                          const first = smartQueries[p]?.[0];
                          if (first?.url) {
                            window.open(first.url, '_blank', 'noopener,noreferrer');
                          }
                        });
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                    >
                      Open All 4 Portals <ExternalLink className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {PLATFORMS.map((platform) => {
                      const meta = PLATFORM_META[platform];
                      const list = smartQueries[platform] || [];
                      return (
                        <div
                          key={platform}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <span
                              className={`w-7 h-7 rounded-lg flex items-center justify-center ${meta.activeClass}`}
                            >
                              <PlatformIcon platform={platform} className="w-4 h-4" />
                            </span>
                            <span className="text-xs font-bold text-slate-800">{meta.label}</span>
                          </div>
                          <div className="space-y-1.5">
                            {list.map((q, idx) => (
                              <a
                                key={idx}
                                href={q.url}
                                target="_blank"
                                rel="noreferrer"
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700 hover:border-indigo-400 hover:text-indigo-700 transition-colors"
                              >
                                <span className="truncate">{q.label}</span>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              </a>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Discovered Candidates (with 1-Click Pin) */}
              {totalCandidates > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                    Discovered Candidates ({totalCandidates})
                  </h3>
                  {PLATFORMS.map((platform) => {
                    const items = record.discoveredCandidates?.[platform] || [];
                    if (items.length === 0) return null;
                    const meta = PLATFORM_META[platform];
                    const pinnedUrl = record.profiles?.[platform] || '';
                    return (
                      <div key={platform} className="space-y-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                          <PlatformIcon platform={platform} className="w-3.5 h-3.5" />
                          {meta.label} ({items.length})
                        </div>
                        {items.map((cand, idx) => {
                          const isPinned = pinnedUrl === cand.url;
                          return (
                            <div
                              key={idx}
                              className={`rounded-xl border p-3 ${
                                isPinned
                                  ? 'border-emerald-300 bg-emerald-50/40'
                                  : 'border-slate-200 bg-white'
                              }`}
                            >
                              <a
                                href={cand.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-xs font-semibold text-indigo-700 hover:underline line-clamp-1"
                              >
                                {cand.title}
                              </a>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {cand.url}
                              </p>
                              <div className="mt-2 flex items-center justify-end gap-2">
                                <a
                                  href={cand.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs text-slate-700"
                                >
                                  Open <ExternalLink className="w-3 h-3" />
                                </a>
                                <button
                                  onClick={() => handlePinCandidate(platform, cand.url)}
                                  className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                                    isPinned
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                  }`}
                                >
                                  {isPinned ? (
                                    <>
                                      <Check className="w-3 h-3" /> Pinned
                                    </>
                                  ) : (
                                    <>
                                      <Pin className="w-3 h-3" /> Pin Link
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Quick Paste & Save Confirmed Links Right Below */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Paste Confirmed Profile Links
                  </h3>
                  <button
                    onClick={() => handleSaveProfiles()}
                    disabled={savingProfiles}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 cursor-pointer"
                  >
                    {savingProfiles ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Save All
                  </button>
                </div>
                {PLATFORMS.map((platform) => {
                  const meta = PLATFORM_META[platform];
                  const val = profileInputs[platform];
                  return (
                    <div key={platform} className="flex items-center gap-2">
                      <div
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                          val ? meta.activeClass : meta.inactiveClass
                        }`}
                      >
                        <PlatformIcon platform={platform} className="w-4 h-4" />
                      </div>
                      <input
                        type="url"
                        value={val}
                        onChange={(e) =>
                          setProfileInputs((p) => ({ ...p, [platform]: e.target.value }))
                        }
                        onBlur={() => {
                          if (val !== (record.profiles?.[platform] || '')) {
                            handleSaveProfiles();
                          }
                        }}
                        placeholder={`${meta.label}: ${meta.placeholder}`}
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-base sm:text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: NOTES & STATUS HISTORY */}
          {tab === 'notes' && (
            <div className="space-y-5">
              {isAdmin ? (
                <>
                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Update Status
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {STATUS_OPTIONS.map((st) => {
                        const active = record.status === st;
                        const style = STATUS_STYLES[st] || STATUS_STYLES.New;
                        return (
                          <button
                            key={st}
                            onClick={() => handleStatusChange(st)}
                            className={`flex items-center justify-center gap-1.5 px-2.5 py-2.5 rounded-xl border text-xs font-semibold cursor-pointer text-center ${
                              active
                                ? `${style.badge} ring-2 ring-indigo-500/40`
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                            <span className="truncate">{st}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Family Notes &amp; Remarks
                    </label>
                    <textarea
                      rows={4}
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      placeholder="Add call notes, feedback, or follow-up details..."
                      className="w-full rounded-xl border border-slate-300 bg-white p-3.5 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                    />
                    <div className="flex justify-end">
                      <button
                        onClick={handleSaveNotes}
                        disabled={savingNotes}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer"
                      >
                        {savingNotes ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Save className="w-3.5 h-3.5" />
                        )}
                        Save Notes
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Notes &amp; Remarks
                  </div>
                  <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                    {record.notes || 'No notes added yet.'}
                  </p>
                </div>
              )}

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Status History
                </h3>
                <div className="space-y-3 border-l-2 border-slate-200 ml-2 pl-4">
                  {(record.statusHistory || []).map((entry, idx) => {
                    const style = STATUS_STYLES[entry.status] || STATUS_STYLES.New;
                    return (
                      <div key={idx} className="relative">
                        <span
                          className={`absolute -left-[21px] top-1.5 w-2.5 h-2.5 rounded-full ring-4 ring-white ${style.dot}`}
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${style.badge}`}
                          >
                            {entry.status}
                          </span>
                          <span className="text-xs text-slate-400">
                            {new Date(entry.at).toLocaleDateString()}
                          </span>
                        </div>
                        <p className="text-sm text-slate-600 mt-1">{entry.note}</p>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Tap-to-Zoom Photo Lightbox */}
      {lightboxUrl && (
        <div
          onClick={closeLightbox}
          onContextMenu={(e) => {
            if (!isAdmin) e.preventDefault();
          }}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
        >
          <button
            onClick={closeLightbox}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            aria-label="Close photo"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxUrl}
            alt={record.name}
            draggable={isAdmin}
            className={`max-w-full max-h-[90vh] rounded-xl object-contain ${
              !isAdmin ? 'pointer-events-none select-none' : ''
            }`}
          />
        </div>
      )}
    </div>
  );
};

const TabButton: React.FC<{
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  badge?: string;
}> = ({ active, onClick, icon, label, badge }) => (
  <button
    onClick={onClick}
    className={`inline-flex items-center justify-center gap-1.5 px-2 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
      active
        ? 'border-indigo-600 text-indigo-700'
        : 'border-transparent text-slate-500 hover:text-slate-800'
    }`}
  >
    {icon}
    <span className="truncate">{label}</span>
    {badge && (
      <span className="px-1.5 rounded-full bg-indigo-100 text-indigo-700 text-[10px]">
        {badge}
      </span>
    )}
  </button>
);

const InfoSection: React.FC<{
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, icon, children }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-4">
    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2 pb-2.5 mb-3 border-b border-slate-100">
      {icon}
      {title}
    </h4>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">{children}</div>
  </div>
);

const GotrasInfoRow: React.FC<{
  value?: string;
  familyProfiles?: FamilyBiodata[];
}> = ({ value, familyProfiles }) => {
  const flagged = findFlaggedGotras(value, familyProfiles);

  if (!value) {
    return <InfoRow label="Gotras" value="" full />;
  }

  if (flagged.length === 0) {
    return (
      <div className="sm:col-span-2">
        <span className="block text-xs font-medium text-slate-400">Gotras</span>
        <span className="inline-block text-sm sm:text-[15px] leading-relaxed mt-1 text-slate-800 font-medium bg-slate-100/80 border border-slate-200/80 px-2.5 py-1 rounded-lg">
          {value}
        </span>
      </div>
    );
  }

  const segments = splitTextByFlaggedGotras(value, familyProfiles);

  return (
    <div className="sm:col-span-2">
      <span className="block text-xs font-medium text-slate-400 mb-1">Gotras</span>
      <div className="rounded-xl border-2 border-red-400 bg-red-50/95 p-3 space-y-2 shadow-2xs">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-red-800">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            Same Gotra Flagged
          </span>
          <div className="flex items-center gap-1.5 flex-wrap">
            {flagged.map((g) => (
              <span
                key={g}
                className="px-2 py-0.5 rounded-full bg-red-600 text-white text-[11px] font-bold shadow-2xs"
              >
                {g}
              </span>
            ))}
          </div>
        </div>
        <div className="text-sm sm:text-[15px] leading-relaxed text-red-950 font-medium">
          {segments.map((seg, idx) =>
            seg.flagged ? (
              <mark
                key={idx}
                className="bg-red-600 text-white font-bold px-1.5 py-0.5 rounded-md mx-0.5 shadow-2xs"
                title={`Matches family gotra (${seg.canonical || seg.text})`}
              >
                {seg.text}
              </mark>
            ) : (
              <React.Fragment key={idx}>{seg.text}</React.Fragment>
            )
          )}
        </div>
      </div>
    </div>
  );
};

const InfoRow: React.FC<{
  label: string;
  value?: string;
  full?: boolean;
  highlight?: boolean;
}> = ({ label, value, full, highlight }) => (
  <div className={full ? 'sm:col-span-2' : ''}>
    <span className="block text-xs font-medium text-slate-400">{label}</span>
    <span
      className={`block text-sm sm:text-[15px] leading-relaxed mt-0.5 ${
        highlight && value
          ? 'text-rose-800 font-semibold bg-rose-50 px-2.5 py-1 rounded-lg inline-block'
          : 'text-slate-900'
      }`}
    >
      {value || '—'}
    </span>
  </div>
);
