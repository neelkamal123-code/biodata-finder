import React, { useEffect, useRef, useState } from 'react';
import {
  FileDown,
  Copy,
  Check,
  FileText,
  Lock,
  Unlock,
  ChevronDown,
  ChevronUp,
  Plus,
  Trash2,
  Save,
  Loader2,
  Palette,
  Sparkles,
  GraduationCap,
  Briefcase,
  Users,
  MapPin,
  Heart,
  Share2,
  Camera,
  Image as ImageIcon,
  Download,
  X,
} from 'lucide-react';
import { api, compressImageFile } from '../api';
import type { FamilyBiodata, LabeledItem } from '../types';
import {
  buildWhatsAppText,
  downloadPhotoFile,
  openWhatsAppDirect,
  shareOrDownloadFamilyPdf,
  shareOrDownloadFamilyText,
  shareOrDownloadFamilyWord,
  sharePhotoFiles,
  type BiodataTheme,
} from '../utils/biodataExport';

interface OurBiodatasSectionProps {
  profiles: FamilyBiodata[];
  isAdmin: boolean;
  onUpdated: (profile: FamilyBiodata) => void;
  onToast: (msg: string) => void;
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m5.81 13.99c-.25.7-1.44 1.34-1.99 1.42-.51.08-1.16.11-1.87-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.31-5.09-4.51-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.2 1.04-2.5.27-.3.6-.37.8-.37h.58c.19 0 .44-.07.69.52.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.65-.08.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.12.08.72-.17 1.42z" />
  </svg>
);

const THEME_PREVIEWS: Record<
  BiodataTheme,
  {
    label: string;
    outerBorder: string;
    innerBorder: string;
    headerGradient: string;
    sectionBg: string;
    sectionBorder: string;
    sectionTitle: string;
    labelText: string;
    pageBg: string;
    serif: boolean;
  }
> = {
  royal: {
    label: 'Classic Royal Gold',
    outerBorder: 'border-amber-600/80',
    innerBorder: 'border-amber-300/80',
    headerGradient: 'from-[#6d1d2d] to-[#4b1120] text-amber-50',
    sectionBg: 'bg-amber-50/50',
    sectionBorder: 'border-amber-200/80',
    sectionTitle: 'text-amber-900',
    labelText: 'text-[#6d1d2d]',
    pageBg: 'bg-[#fffdf9]',
    serif: true,
  },
  modern: {
    label: 'Modern Editorial',
    outerBorder: 'border-slate-700',
    innerBorder: 'border-slate-200',
    headerGradient: 'from-slate-800 to-indigo-900 text-white',
    sectionBg: 'bg-slate-50',
    sectionBorder: 'border-slate-200',
    sectionTitle: 'text-indigo-800',
    labelText: 'text-indigo-900',
    pageBg: 'bg-white',
    serif: false,
  },
  rose: {
    label: 'Warm Heritage Rose',
    outerBorder: 'border-rose-700/80',
    innerBorder: 'border-rose-200',
    headerGradient: 'from-rose-800 to-rose-950 text-rose-50',
    sectionBg: 'bg-rose-50/50',
    sectionBorder: 'border-rose-200/80',
    sectionTitle: 'text-rose-900',
    labelText: 'text-rose-900',
    pageBg: 'bg-[#fffcfd]',
    serif: true,
  },
};

export const OurBiodatasSection: React.FC<OurBiodatasSectionProps> = ({
  profiles,
  isAdmin,
  onUpdated,
  onToast,
}) => {
  const [selectedId, setSelectedId] = useState<string>(profiles[0]?.id || 'shweta');
  const [theme, setTheme] = useState<BiodataTheme>('royal');
  const [copied, setCopied] = useState(false);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Photos state
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [sharingPhotos, setSharingPhotos] = useState(false);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ id: string; url: string } | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  // Tucked-away edit controls (Admin only)
  const [manageExpanded, setManageExpanded] = useState(false);
  const [editUnlocked, setEditUnlocked] = useState(false);
  const [form, setForm] = useState<FamilyBiodata | null>(null);
  const [saving, setSaving] = useState(false);

  const activeProfile = profiles.find((p) => p.id === selectedId) || profiles[0] || null;

  useEffect(() => {
    if (activeProfile) {
      setForm(JSON.parse(JSON.stringify(activeProfile)));
      setManageExpanded(false);
      setEditUnlocked(false);
      setLightboxPhoto(null);
    }
  }, [activeProfile?.id]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onPopState = (e: PopStateEvent) => {
      if (e.state?.__bpNav !== 'lightbox') {
        setLightboxPhoto(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [lightboxPhoto]);

  if (!activeProfile) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-12 text-center text-sm text-slate-500">
        Loading biodatas...
      </div>
    );
  }

  const t = THEME_PREVIEWS[theme];
  const photos = activeProfile.photos || [];

  const openLightbox = (photo: { id: string; url: string }) => {
    setLightboxPhoto(photo);
    if (window.history.state?.__bpNav !== 'lightbox') {
      window.history.pushState({ __bpNav: 'lightbox' }, '');
    }
  };

  const closeLightbox = () => {
    setLightboxPhoto(null);
    if (window.history.state?.__bpNav === 'lightbox') {
      window.history.back();
    }
  };

  const handleCopyWhatsApp = () => {
    navigator.clipboard.writeText(buildWhatsAppText(activeProfile));
    setCopied(true);
    onToast(`Copied ${activeProfile.name}'s WhatsApp text`);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareNative = async () => {
    const text = buildWhatsAppText(activeProfile);
    if (navigator.share) {
      try {
        await navigator.share({
          title: activeProfile.title || `Biodata of ${activeProfile.name}`,
          text,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    navigator.clipboard.writeText(text);
    setCopied(true);
    onToast(`Copied ${activeProfile.name}'s biodata — ready to share`);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareWhatsAppDirect = () => {
    openWhatsAppDirect(buildWhatsAppText(activeProfile));
  };

  const handleSharePdf = async () => {
    setExportingKey('pdf');
    try {
      const res = await shareOrDownloadFamilyPdf(activeProfile, theme);
      if (res === 'downloaded') onToast(`Saved PDF for ${activeProfile.name}`);
      else if (res === 'shared') onToast('Shared PDF');
    } catch {
      onToast('Could not generate PDF');
    } finally {
      setExportingKey(null);
    }
  };

  const handleShareWord = async () => {
    setExportingKey('word');
    try {
      const res = await shareOrDownloadFamilyWord(activeProfile, theme);
      if (res === 'downloaded') onToast(`Saved Word file for ${activeProfile.name}`);
      else if (res === 'shared') onToast('Shared Word file');
    } catch {
      onToast('Could not generate Word file');
    } finally {
      setExportingKey(null);
    }
  };

  const handleShareTxt = async () => {
    setExportingKey('txt');
    try {
      const res = await shareOrDownloadFamilyText(activeProfile);
      if (res === 'downloaded') onToast(`Saved text file for ${activeProfile.name}`);
      else if (res === 'shared') onToast('Shared text file');
    } catch {
      onToast('Could not generate text file');
    } finally {
      setExportingKey(null);
    }
  };

  // Admin Photo Handlers
  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0 || !isAdmin) return;
    setUploadingPhoto(true);
    try {
      let latest = activeProfile;
      for (const file of files) {
        const compressed = await compressImageFile(file);
        const res = await api.uploadFamilyPhoto(activeProfile.id, compressed);
        latest = res.profile;
      }
      onUpdated(latest);
      onToast(`Uploaded ${files.length} photo${files.length === 1 ? '' : 's'} for ${activeProfile.name}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Photo upload failed');
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async (photoId: string) => {
    if (!isAdmin) return;
    if (!window.confirm('Delete this photo?')) return;
    try {
      const res = await api.deleteFamilyPhoto(activeProfile.id, photoId);
      onUpdated(res.profile);
      if (lightboxPhoto?.id === photoId) setLightboxPhoto(null);
      onToast('Photo deleted');
    } catch {
      onToast('Could not delete photo');
    }
  };

  const handleShareSinglePhoto = async (photoId: string, index: number) => {
    if (!isAdmin) return;
    setSharingPhotos(true);
    try {
      const slug = activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const res = await sharePhotoFiles(
        [{ url: `/api/photos/${encodeURIComponent(photoId)}`, filename: `${slug}-photo-${index + 1}.jpg` }],
        `${activeProfile.name} Photo`
      );
      if (res === 'downloaded') onToast('Photo saved');
    } catch {
      onToast('Could not share photo');
    } finally {
      setSharingPhotos(false);
    }
  };

  const handleShareAllPhotos = async () => {
    if (!isAdmin || photos.length === 0) return;
    setSharingPhotos(true);
    try {
      const slug = activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const res = await sharePhotoFiles(
        photos.map((p, idx) => ({
          url: `/api/photos/${encodeURIComponent(p.id)}`,
          filename: `${slug}-photo-${idx + 1}.jpg`,
        })),
        `${activeProfile.name} Photos`
      );
      if (res === 'downloaded') onToast('Photos saved');
    } catch {
      onToast('Could not share photos');
    } finally {
      setSharingPhotos(false);
    }
  };

  const handleDownloadSinglePhoto = async (photoId: string, index: number) => {
    if (!isAdmin) return;
    try {
      const slug = activeProfile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      await downloadPhotoFile(
        `/api/photos/${encodeURIComponent(photoId)}`,
        `${slug}-photo-${index + 1}.jpg`
      );
      onToast('Photo downloaded');
    } catch {
      onToast('Could not download photo');
    }
  };

  const handleSave = async () => {
    if (!form) return;
    setSaving(true);
    try {
      const res = await api.updateFamilyBiodata(activeProfile.id, form);
      onUpdated(res.profile);
      setEditUnlocked(false);
      setManageExpanded(false);
      onToast(`Updated ${res.profile.name}'s biodata`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to update biodata');
    } finally {
      setSaving(false);
    }
  };

  const updateListItem = (
    listKey: 'educationItems' | 'careerItems' | 'siblingItems',
    idx: number,
    field: keyof LabeledItem,
    value: string
  ) => {
    setForm((prev) => {
      if (!prev) return prev;
      const copy = [...prev[listKey]];
      copy[idx] = { ...copy[idx], [field]: value };
      return { ...prev, [listKey]: copy };
    });
  };

  const addListItem = (listKey: 'educationItems' | 'careerItems' | 'siblingItems') => {
    setForm((prev) => {
      if (!prev) return prev;
      return { ...prev, [listKey]: [...prev[listKey], { label: '', value: '' }] };
    });
  };

  const removeListItem = (
    listKey: 'educationItems' | 'careerItems' | 'siblingItems',
    idx: number
  ) => {
    setForm((prev) => {
      if (!prev) return prev;
      return { ...prev, [listKey]: prev[listKey].filter((_, i) => i !== idx) };
    });
  };

  return (
    <div className="space-y-5">
      {/* Top Switcher Cards for Shweta & Suchita */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {profiles.map((p) => {
          const isSelected = p.id === activeProfile.id;
          return (
            <button
              key={p.id}
              onClick={() => setSelectedId(p.id)}
              className={`text-left rounded-2xl border p-4 sm:p-5 transition-all cursor-pointer ${
                isSelected
                  ? 'border-indigo-500 bg-white ring-2 ring-indigo-500/20 shadow-sm'
                  : 'border-slate-200 bg-white/80 hover:bg-white hover:border-slate-300'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-base font-bold text-slate-900">{p.name}</span>
                    {p.age !== null && (
                      <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                        {p.age} yrs
                      </span>
                    )}
                    <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                      {p.height}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1.5 line-clamp-1">{p.tagline}</p>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-full shrink-0 ${
                    isSelected
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {isSelected ? 'Viewing' : 'Open'}
                </span>
              </div>
              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                <span>DOB: {p.dob}</span>
                <span>Gotras: {p.gotras}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Formatted Biodata Sheet OR Unlocked Editor */}
      {editUnlocked && form ? (
        <div className="bg-white rounded-2xl border-2 border-amber-300 shadow-sm p-5 sm:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center">
                <Unlock className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Editing Unlocked: {activeProfile.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Make your changes carefully and save — editing re-locks automatically afterwards.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setForm(JSON.parse(JSON.stringify(activeProfile)));
                  setEditUnlocked(false);
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-medium text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel &amp; Lock
              </button>
              <button
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                Save Changes
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <EditField label="Full Name" value={form.name} onChange={(v) => setForm({ ...form, name: v })} />
            <EditField label="Title" value={form.title} onChange={(v) => setForm({ ...form, title: v })} />
            <EditField label="Subtitle / Tagline" value={form.tagline} onChange={(v) => setForm({ ...form, tagline: v })} />
            <EditField label="Date of Birth" value={form.dob} onChange={(v) => setForm({ ...form, dob: v })} />
            <EditField label="Place of Birth" value={form.pob} onChange={(v) => setForm({ ...form, pob: v })} />
            <EditField label="Time of Birth" value={form.tob} onChange={(v) => setForm({ ...form, tob: v })} />
            <EditField label="Height" value={form.height} onChange={(v) => setForm({ ...form, height: v })} />
            <EditField label="Marital Status" value={form.maritalStatus} onChange={(v) => setForm({ ...form, maritalStatus: v })} />
            <EditField label="Qualifications" value={form.qualifications} onChange={(v) => setForm({ ...form, qualifications: v })} />
          </div>

          <EditableListGroup
            title="Education"
            items={form.educationItems}
            onUpdate={(i, f, v) => updateListItem('educationItems', i, f, v)}
            onAdd={() => addListItem('educationItems')}
            onRemove={(i) => removeListItem('educationItems', i)}
          />

          <EditableListGroup
            title="Career / Job Details"
            items={form.careerItems}
            onUpdate={(i, f, v) => updateListItem('careerItems', i, f, v)}
            onAdd={() => addListItem('careerItems')}
            onRemove={(i) => removeListItem('careerItems', i)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <EditField label="Father" value={form.father} onChange={(v) => setForm({ ...form, father: v })} />
            <EditField label="Mother" value={form.mother} onChange={(v) => setForm({ ...form, mother: v })} />
          </div>

          <EditableListGroup
            title="Siblings"
            items={form.siblingItems}
            onUpdate={(i, f, v) => updateListItem('siblingItems', i, f, v)}
            onAdd={() => addListItem('siblingItems')}
            onRemove={(i) => removeListItem('siblingItems', i)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <EditField label="Gotras" value={form.gotras} onChange={(v) => setForm({ ...form, gotras: v })} />
            <EditField label="Hobbies" value={form.hobbies} onChange={(v) => setForm({ ...form, hobbies: v })} />
            <div className="sm:col-span-2">
              <EditField label="Partner Preferences" value={form.preferences} onChange={(v) => setForm({ ...form, preferences: v })} />
            </div>
            <EditField label="Present Address" value={form.address} onChange={(v) => setForm({ ...form, address: v })} />
            <EditField label="Native Place" value={form.nativePlace} onChange={(v) => setForm({ ...form, nativePlace: v })} />
            <div className="sm:col-span-2">
              <EditField label="Contact Numbers" value={form.contact} onChange={(v) => setForm({ ...form, contact: v })} />
            </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">More Info</label>
                <textarea
                  rows={3}
                  value={form.moreInfo}
                  onChange={(e) => setForm({ ...form, moreInfo: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
                />
              </div>
          </div>
        </div>
      ) : (
        <>
          {/* THEME SELECTION BAR (Above Shweta / Suchita's biodata) */}
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 px-4 py-3 shadow-2xs flex flex-wrap items-center justify-between gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <Palette className="w-3.5 h-3.5 text-indigo-600" />
              Biodata Theme
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(THEME_PREVIEWS) as BiodataTheme[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setTheme(key)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                    theme === key
                      ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {THEME_PREVIEWS[key].label}
                </button>
              ))}
            </div>
          </div>

          {/* BEAUTIFUL FORMATTED PREVIEW SHEET */}
          <div className={`max-w-4xl mx-auto rounded-2xl border-2 ${t.outerBorder} ${t.pageBg} p-2 sm:p-2.5 shadow-md`}>
            <div className={`rounded-xl border ${t.innerBorder} p-4 sm:p-8 space-y-5`}>
              {/* Header Banner */}
              <div className={`rounded-xl bg-gradient-to-br ${t.headerGradient} px-5 py-6 sm:py-7 text-center shadow-xs`}>
                <div className="text-[11px] uppercase tracking-[0.25em] opacity-85 mb-1.5">
                  Marriage Biodata
                </div>
                <h2 className={`text-2xl sm:text-3xl font-bold ${t.serif ? 'font-serif' : ''}`}>
                  {activeProfile.name}
                </h2>
                {activeProfile.tagline && (
                  <p className="text-xs sm:text-sm opacity-90 mt-2 max-w-2xl mx-auto">
                    {activeProfile.tagline}
                  </p>
                )}
              </div>

              <SheetSection title="Personal Details" icon={<Sparkles className="w-3.5 h-3.5" />} theme={t}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                  <SheetRow label="Name" value={activeProfile.name} labelClass={t.labelText} />
                  <SheetRow
                    label="D.O.B"
                    value={`${activeProfile.dob}${activeProfile.age !== null ? ` (${activeProfile.age} yrs)` : ''}`}
                    labelClass={t.labelText}
                  />
                  <SheetRow label="P.O.B" value={activeProfile.pob} labelClass={t.labelText} />
                  {activeProfile.tob && <SheetRow label="T.O.B" value={activeProfile.tob} labelClass={t.labelText} />}
                  <SheetRow label="Height" value={activeProfile.height} labelClass={t.labelText} />
                  <SheetRow label="Marital Status" value={activeProfile.maritalStatus} labelClass={t.labelText} />
                </div>
              </SheetSection>

              <SheetSection title="Education & Qualifications" icon={<GraduationCap className="w-3.5 h-3.5" />} theme={t}>
                <div className="space-y-2">
                  {activeProfile.educationItems.map((item, i) => (
                    <SheetRow key={i} label={item.label} value={item.value} labelClass={t.labelText} />
                  ))}
                  {activeProfile.qualifications && (
                    <div className="pt-2 mt-2 border-t border-slate-200/70">
                      <SheetRow label="Qualifications" value={activeProfile.qualifications} labelClass={t.labelText} boldValue />
                    </div>
                  )}
                </div>
              </SheetSection>

              {activeProfile.careerItems.length > 0 && (
                <SheetSection title="Career & Professional Details" icon={<Briefcase className="w-3.5 h-3.5" />} theme={t}>
                  <div className="space-y-2">
                    {activeProfile.careerItems.map((item, i) => (
                      <SheetRow key={i} label={item.label} value={item.value} labelClass={t.labelText} />
                    ))}
                  </div>
                </SheetSection>
              )}

              <SheetSection title="Family Background" icon={<Users className="w-3.5 h-3.5" />} theme={t}>
                <div className="space-y-2">
                  <SheetRow label="Father" value={activeProfile.father} labelClass={t.labelText} />
                  <SheetRow label="Mother" value={activeProfile.mother} labelClass={t.labelText} />
                  {activeProfile.siblingItems.map((s, i) => (
                    <SheetRow key={i} label={s.label} value={s.value} labelClass={t.labelText} />
                  ))}
                  <div className="pt-2 mt-2 border-t border-slate-200/70">
                    <SheetRow label="Gotras" value={activeProfile.gotras} labelClass={t.labelText} boldValue />
                  </div>
                </div>
              </SheetSection>

              <SheetSection title="Hobbies & Partner Preferences" icon={<Heart className="w-3.5 h-3.5" />} theme={t}>
                <div className="space-y-2">
                  <SheetRow label="Hobbies" value={activeProfile.hobbies} labelClass={t.labelText} />
                  <SheetRow label="Preferences" value={activeProfile.preferences} labelClass={t.labelText} />
                  {activeProfile.moreInfo && (
                    <SheetRow label="More Info" value={activeProfile.moreInfo} labelClass={t.labelText} />
                  )}
                </div>
              </SheetSection>

              <SheetSection title="Address & Contact" icon={<MapPin className="w-3.5 h-3.5" />} theme={t}>
                <div className="space-y-2">
                  <SheetRow label="Address" value={activeProfile.address} labelClass={t.labelText} />
                  <SheetRow label="Native Place" value={activeProfile.nativePlace} labelClass={t.labelText} />
                  <SheetRow label="Contact" value={activeProfile.contact} labelClass={t.labelText} boldValue />
                </div>
              </SheetSection>
            </div>
          </div>

          {/* DIRECT SHARE & EXPORT BAR (Below Shweta / Suchita's biodata only) */}
          <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-indigo-200/80 p-4 sm:p-5 shadow-2xs space-y-4">
            <div className="flex items-center justify-between gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-900">
                <Share2 className="w-3.5 h-3.5 text-indigo-600" />
                Share &amp; Export {activeProfile.name}&apos;s Biodata
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <button
                onClick={handleShareNative}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shadow-xs cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                Share
              </button>

              <button
                onClick={handleShareWhatsAppDirect}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#25D366] text-white text-xs font-semibold hover:bg-[#1fb858] shadow-xs cursor-pointer"
              >
                <WhatsAppIcon className="w-4 h-4" />
                WhatsApp
              </button>

              <button
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Copy className="w-4 h-4 text-emerald-600" />
                )}
                {copied ? 'Copied!' : 'Copy Text'}
              </button>

              <button
                onClick={handleSharePdf}
                disabled={exportingKey === 'pdf'}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
              >
                {exportingKey === 'pdf' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4" />
                )}
                Share PDF
              </button>

              <button
                onClick={handleShareWord}
                disabled={exportingKey === 'word'}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                {exportingKey === 'word' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileDown className="w-4 h-4 text-blue-600" />
                )}
                Word (.doc)
              </button>

              <button
                onClick={handleShareTxt}
                disabled={exportingKey === 'txt'}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
              >
                {exportingKey === 'txt' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4 text-slate-500" />
                )}
                TXT
              </button>
            </div>
          </div>

          {/* PHOTOS SECTION (Admin: Upload, View, Share, Download, Delete | Viewers: View Only, No Share/Download!) */}
          {(isAdmin || photos.length > 0) && (
            <div className="max-w-4xl mx-auto bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-indigo-600" />
                  {activeProfile.name}&apos;s Photos ({photos.length})
                </h3>

                {isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                    {photos.length > 0 && (
                      <button
                        onClick={handleShareAllPhotos}
                        disabled={sharingPhotos}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 text-xs font-semibold hover:bg-indigo-100 cursor-pointer disabled:opacity-60"
                      >
                        {sharingPhotos ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                        Share All
                      </button>
                    )}
                    <button
                      onClick={() => photoInputRef.current?.click()}
                      disabled={uploadingPhoto}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-60"
                    >
                      {uploadingPhoto ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Camera className="w-3.5 h-3.5" />
                      )}
                      {uploadingPhoto ? 'Uploading...' : 'Upload Photos'}
                    </button>
                  </div>
                )}
              </div>

              {photos.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 p-6 text-center">
                  <ImageIcon className="w-8 h-8 text-slate-300 mx-auto mb-1.5" />
                  <p className="text-xs text-slate-500">
                    No photos uploaded yet. Tap &quot;Upload Photos&quot; above to add photos for {activeProfile.name}.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {photos.map((ph, idx) => {
                    const src = `/api/photos/${encodeURIComponent(ph.id)}`;
                    return (
                      <div
                        key={ph.id}
                        className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 flex flex-col"
                      >
                        <div
                          onClick={() => openLightbox({ id: ph.id, url: src })}
                          onContextMenu={(e) => {
                            if (!isAdmin) e.preventDefault();
                          }}
                          className="relative aspect-[4/5] cursor-zoom-in select-none"
                          style={!isAdmin ? { WebkitTouchCallout: 'none' } : undefined}
                        >
                          <img
                            src={src}
                            alt={activeProfile.name}
                            draggable={isAdmin}
                            className={`w-full h-full object-cover ${
                              !isAdmin ? 'pointer-events-none select-none' : ''
                            }`}
                          />
                        </div>

                        {/* Admin-only Share / Download / Delete controls below each photo */}
                        {isAdmin && (
                          <div className="p-2 bg-white border-t border-slate-200 flex items-center justify-between gap-1">
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => handleShareSinglePhoto(ph.id, idx)}
                                disabled={sharingPhotos}
                                title="Share photo"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-semibold cursor-pointer"
                              >
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                              <button
                                onClick={() => handleDownloadSinglePhoto(ph.id, idx)}
                                title="Download photo"
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <button
                              onClick={() => handleDeletePhoto(ph.id)}
                              title="Delete photo"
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
          )}
        </>
      )}

      {/* Tucked-away Deep Manage / Unlock Edit Control (ADMIN ONLY) */}
      {isAdmin && !editUnlocked && (
        <div className="max-w-4xl mx-auto pt-1">
          <div className="border-t border-slate-200/80 pt-3 flex flex-col items-end">
            <button
              onClick={() => setManageExpanded((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              Manage Biodata
              {manageExpanded ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {manageExpanded && (
              <div className="mt-2.5 w-full sm:w-auto rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Protected to prevent accidental edits. Unlock to update {activeProfile.name}&apos;s biodata.
                </p>
                <button
                  onClick={() => {
                    setForm(JSON.parse(JSON.stringify(activeProfile)));
                    setEditUnlocked(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Unlock Editing
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Full-Screen Photo Lightbox */}
      {lightboxPhoto && (
        <div
          onClick={closeLightbox}
          onContextMenu={(e) => {
            if (!isAdmin) e.preventDefault();
          }}
          className="fixed inset-0 z-50 bg-black/92 flex flex-col items-center justify-center p-4 gap-4"
        >
          <button
            onClick={closeLightbox}
            className="absolute top-4 right-4 p-2.5 rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
            aria-label="Close photo"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxPhoto.url}
            alt={activeProfile.name}
            draggable={isAdmin}
            className={`max-w-full max-h-[80vh] rounded-xl object-contain ${
              !isAdmin ? 'pointer-events-none select-none' : ''
            }`}
            onClick={(e) => e.stopPropagation()}
          />
          {isAdmin && (
            <div
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-2.5"
            >
              <button
                onClick={() => handleShareSinglePhoto(lightboxPhoto.id, 0)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
              >
                <Share2 className="w-4 h-4" /> Share Photo
              </button>
              <button
                onClick={() => handleDownloadSinglePhoto(lightboxPhoto.id, 0)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/15 text-white text-xs font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" /> Download
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const SheetSection: React.FC<{
  title: string;
  icon: React.ReactNode;
  theme: (typeof THEME_PREVIEWS)[BiodataTheme];
  children: React.ReactNode;
}> = ({ title, icon, theme, children }) => (
  <div className={`rounded-xl border ${theme.sectionBorder} overflow-hidden`}>
    <div
      className={`${theme.sectionBg} px-4 py-2 border-b ${theme.sectionBorder} flex items-center gap-2 text-xs font-bold uppercase tracking-wider ${theme.sectionTitle} ${
        theme.serif ? 'font-serif' : ''
      }`}
    >
      {icon}
      {title}
    </div>
    <div className="px-4 py-3.5 bg-white/80">{children}</div>
  </div>
);

const SheetRow: React.FC<{
  label: string;
  value?: string;
  labelClass: string;
  boldValue?: boolean;
}> = ({ label, value, labelClass, boldValue }) => {
  if (!value) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-12 gap-1 sm:gap-3 text-sm">
      <div className={`sm:col-span-4 font-semibold text-xs sm:text-sm ${labelClass}`}>{label}</div>
      <div
        className={`sm:col-span-8 text-slate-800 whitespace-pre-line ${
          boldValue ? 'font-semibold' : ''
        }`}
      >
        {value}
      </div>
    </div>
  );
};

const EditField: React.FC<{
  label: string;
  value: string;
  onChange: (val: string) => void;
}> = ({ label, value, onChange }) => (
  <div>
    <label className="block text-xs font-medium text-slate-600 mb-1">{label}</label>
    <input
      type="text"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
    />
  </div>
);

const EditableListGroup: React.FC<{
  title: string;
  items: LabeledItem[];
  onUpdate: (idx: number, field: keyof LabeledItem, val: string) => void;
  onAdd: () => void;
  onRemove: (idx: number) => void;
}> = ({ title, items, onUpdate, onAdd, onRemove }) => (
  <div className="space-y-2.5 rounded-xl border border-slate-200 p-3.5 bg-slate-50/50">
    <div className="flex items-center justify-between">
      <span className="text-xs font-semibold text-slate-700">{title}</span>
      <button
        type="button"
        onClick={onAdd}
        className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
      >
        <Plus className="w-3.5 h-3.5" /> Add Row
      </button>
    </div>
    <div className="space-y-2.5">
      {items.map((item, idx) => (
        <div
          key={idx}
          className="grid grid-cols-12 gap-2 items-center"
        >
          <input
            type="text"
            placeholder="Label (e.g. Graduation)"
            value={item.label}
            onChange={(e) => onUpdate(idx, 'label', e.target.value)}
            className="col-span-10 sm:col-span-4 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
          />
          <button
            type="button"
            onClick={() => onRemove(idx)}
            className="col-span-2 sm:col-span-1 sm:order-3 p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 justify-self-end cursor-pointer"
            title="Remove row"
            aria-label="Remove row"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <input
            type="text"
            placeholder="Details"
            value={item.value}
            onChange={(e) => onUpdate(idx, 'value', e.target.value)}
            className="col-span-12 sm:col-span-7 sm:order-2 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-800 focus:outline-none focus:border-indigo-500"
          />
        </div>
      ))}
    </div>
  </div>
);
