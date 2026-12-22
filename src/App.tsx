import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Download,
  LayoutGrid,
  Table2,
  Users,
  CheckCircle2,
  MapPin,
  Sparkles,
  Copy,
  Check,
  Cloud,
  FileText,
  BookOpen,
  ExternalLink,
  Lock,
  ShieldCheck,
  Camera,
  Loader2,
  X,
} from 'lucide-react';
import { api } from './api';
import type {
  BiodataRecord,
  FamilyBiodata,
  ForPerson,
  PlatformKey,
  SummaryStats,
  SyncConfig,
  TrackingStatus,
  UserRole,
} from './types';
import { AccessGate } from './components/AccessGate';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AddBiodataModal } from './components/AddBiodataModal';
import { DetailDrawer, type DrawerTab } from './components/DetailDrawer';
import { OurBiodatasSection } from './components/OurBiodatasSection';
import { DriveSyncModal } from './components/DriveSyncModal';
import {
  ForPersonBadge,
  PLATFORM_META,
  PlatformIcon,
  STATUS_OPTIONS,
  STATUS_SHORT_LABELS,
  STATUS_STYLES,
  StatusColorDot,
  StatusPill,
  StatusSelect,
} from './components/PlatformIcons';

type StatusFilter = 'ALL' | TrackingStatus | 'MISSING_PROFILES';
type ForFilter = 'ALL' | ForPerson;
type SortMode = 'newest' | 'name' | 'age-asc' | 'age-desc';

const PLATFORMS: PlatformKey[] = ['linkedin', 'facebook', 'instagram', 'google'];

const EMPTY_SUMMARY: SummaryStats = {
  total: 0,
  newCount: 0,
  reviewed: 0,
  contacted: 0,
  inTalks: 0,
  agreed: 0,
  notRequired: 0,
  missingProfiles: 0,
};

function getStatusCount(summary: SummaryStats, status: TrackingStatus): number {
  switch (status) {
    case 'New':
      return summary.newCount;
    case 'Reviewed':
      return summary.reviewed;
    case 'Contacted (Our Side)':
      return summary.contacted;
    case 'In Talks (Both Sides)':
      return summary.inTalks;
    case 'Agreed':
      return summary.agreed;
    case 'Not Required':
      return summary.notRequired;
  }
}

const PLACEHOLDER_LOCATION_RE =
  /^(?:not\s*(?:specified|mentioned|available|known|given|provided|applicable|disclosed|shared)|unspecified|unknown|n\s*\/\s*a|na|none|nil|null|[-–—._,\s]+)(?:\s*[\/,;|-]\s*(?:not\s*(?:specified|mentioned|available|known|given|provided|applicable|disclosed|shared)|unspecified|unknown|n\s*\/\s*a|na|none|nil|null))*\.?$/i;

function cleanLocationValue(val?: string | null): string {
  if (!val) return '';
  const trimmed = val.replace(/\s+/g, ' ').trim();
  if (!trimmed || PLACEHOLDER_LOCATION_RE.test(trimmed)) return '';
  return trimmed;
}

function getDisplayLocation(r: BiodataRecord): string {
  const fromAddress = cleanLocationValue(r.address);
  if (fromAddress) return fromAddress;

  const fromPob = cleanLocationValue(r.pob);
  if (fromPob) return fromPob;

  if (r.moreInfo) {
    const match = r.moreInfo.match(
      /^(?:(?:current|present|permanent|family|native|work|job|residential)\s+)?(?:location|city|address|residence|hometown|home\s*town|native\s*place|village|living\s*(?:in|at)|lives?\s*(?:in|at)|residing\s*(?:in|at)|based\s*(?:in|at)|posted\s*(?:in|at))\s*[:=\-–—]+\s*(.+)$/im
    );
    const fromMore = cleanLocationValue(match?.[1]);
    if (fromMore) return fromMore;
  }

  if (r.rawText) {
    const match = r.rawText.match(
      /(?:^|\n)\s*(?:\d{1,2}\s*[.)\-:]\s*)?(?:(?:current|present|permanent|family|native|residential)\s+)?(?:address|location|city|residence|hometown|living\s*(?:in|at)|residing\s*(?:in|at)|native\s*(?:place|village))\s*[:=\-–—]+\s*([^\n]+)/i
    );
    const fromRaw = cleanLocationValue(match?.[1]);
    if (fromRaw) return fromRaw;
  }

  return '';
}

export function App() {
  const [role, setRole] = useState<UserRole | 'checking'>('checking');
  const [adminModalOpen, setAdminModalOpen] = useState(false);

  const [activeSection, setActiveSection] = useState<'grooms' | 'our-biodatas'>('grooms');
  const [familyProfiles, setFamilyProfiles] = useState<FamilyBiodata[]>([]);
  const [syncConfig, setSyncConfig] = useState<SyncConfig | null>(null);
  const [appsScriptTemplate, setAppsScriptTemplate] = useState('');
  const [syncModalOpen, setSyncModalOpen] = useState(false);

  const [records, setRecords] = useState<BiodataRecord[]>([]);
  const [summary, setSummary] = useState<SummaryStats>(EMPTY_SUMMARY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [forFilter, setForFilter] = useState<ForFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<SortMode>('newest');
  const [desktopView, setDesktopView] = useState<'cards' | 'table'>('cards');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('biodata');
  const [toast, setToast] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const isAdmin = role === 'admin';

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const loadData = async (currentRole: UserRole) => {
    if (currentRole === 'none') {
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const [data, fam, sync] = await Promise.all([
        api.listBiodatas(),
        api.listFamilyBiodatas().catch(() => ({ profiles: [] })),
        currentRole === 'admin' ? api.getSyncStatus().catch(() => null) : Promise.resolve(null),
      ]);
      setRecords(data.records);
      setSummary(data.summary);
      setFamilyProfiles(fam.profiles);
      if (sync) {
        setSyncConfig(sync.config);
        setAppsScriptTemplate(sync.appsScriptTemplate);
      } else {
        setSyncConfig(null);
      }
      setError(null);
    } catch (err: any) {
      if (err?.status === 401) {
        setRole('none');
      } else {
        setError(err instanceof Error ? err.message : 'Could not load profiles');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api
      .getAuthMe()
      .then((res) => {
        setRole(res.role);
        if (res.role !== 'none') loadData(res.role);
        else setLoading(false);
      })
      .catch(() => {
        setRole('none');
        setLoading(false);
      });
  }, []);

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    if (nextRole === 'none') {
      setRecords([]);
      setFamilyProfiles([]);
      setSelectedId(null);
      setSyncConfig(null);
    } else {
      if (nextRole === 'viewer' && statusFilter === 'MISSING_PROFILES') {
        setStatusFilter('ALL');
      }
      loadData(nextRole);
      showToast(nextRole === 'admin' ? 'Admin Mode unlocked' : 'Switched to Family View');
    }
  };

  const recomputeSummary = (list: BiodataRecord[]): SummaryStats => {
    const s: SummaryStats = { ...EMPTY_SUMMARY, total: list.length };
    for (const r of list) {
      if (r.status === 'New') s.newCount++;
      else if (r.status === 'Reviewed') s.reviewed++;
      else if (r.status === 'Contacted (Our Side)') s.contacted++;
      else if (r.status === 'In Talks (Both Sides)') s.inTalks++;
      else if (r.status === 'Agreed') s.agreed++;
      else if (r.status === 'Not Required') s.notRequired++;
      const p = r.profiles || {};
      if (!p.linkedin && !p.facebook && !p.instagram && !p.google) {
        s.missingProfiles++;
      }
    }
    return s;
  };

  const handleQuickStatus = async (id: string, nextStatus: TrackingStatus) => {
    if (!isAdmin) return;
    const prev = records;
    const optimistic = records.map((r) => (r.id === id ? { ...r, status: nextStatus } : r));
    setRecords(optimistic);
    setSummary(recomputeSummary(optimistic));

    try {
      const res = await api.updateBiodata(id, { status: nextStatus });
      setRecords((curr) => curr.map((r) => (r.id === id ? res.record : r)));
      setSummary(res.summary);
      showToast(`${res.record.name} → ${nextStatus}`);
    } catch {
      setRecords(prev);
      setSummary(recomputeSummary(prev));
      showToast('Failed to update status');
    }
  };

  const handleCreated = async (created: BiodataRecord[], autoSearch: boolean) => {
    const nextList = [...created, ...records];
    setRecords(nextList);
    setSummary(recomputeSummary(nextList));
    showToast(
      created.length === 1 ? `Added ${created[0].name}` : `Added ${created.length} biodatas`
    );

    if (created.length === 1) {
      openDrawer(created[0].id, autoSearch ? 'finder' : 'biodata');
      if (autoSearch) {
        api
          .searchProfiles(created[0].id)
          .then((res) => {
            setRecords((curr) => curr.map((r) => (r.id === created[0].id ? res.record : r)));
            showToast(res.note);
          })
          .catch(() => {});
      }
    }
  };

  const handleRecordUpdated = (updated: BiodataRecord, toastMsg?: string) => {
    setRecords((curr) => {
      const next = curr.map((r) => (r.id === updated.id ? updated : r));
      setSummary(recomputeSummary(next));
      return next;
    });
    if (toastMsg) showToast(toastMsg);
  };

  const handleRecordDeleted = (id: string) => {
    setRecords((curr) => {
      const next = curr.filter((r) => r.id !== id);
      setSummary(recomputeSummary(next));
      return next;
    });
    if (selectedId === id) closeDrawer();
    showToast('Profile deleted & Sheet updated');
  };

  const handleCopyMobile = (e: React.MouseEvent, id: string, mobile: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(mobile);
    setCopiedId(id);
    showToast('Contact number copied');
    setTimeout(() => setCopiedId(null), 1500);
  };

  const openDrawer = (id: string, tab: DrawerTab = 'biodata') => {
    const currNav = window.history.state?.__bpNav;
    if (currNav === 'drawer' || currNav === 'modal') {
      window.history.replaceState({ __bpNav: 'drawer', recordId: id }, '');
    } else {
      window.history.pushState({ __bpNav: 'drawer', recordId: id }, '');
    }
    setSelectedId(id);
    setDrawerTab(tab);
  };

  const closeDrawer = () => {
    setSelectedId(null);
    const currNav = window.history.state?.__bpNav;
    if (currNav === 'drawer') {
      window.history.back();
    } else if (currNav === 'lightbox') {
      window.history.go(-2);
    }
  };

  const openModal = (modal: 'add' | 'admin' | 'sync') => {
    const currNav = window.history.state?.__bpNav;
    if (currNav === 'modal') {
      window.history.replaceState({ __bpNav: 'modal', modal }, '');
    } else {
      window.history.pushState({ __bpNav: 'modal', modal }, '');
    }
    if (modal === 'add') setAddModalOpen(true);
    else if (modal === 'admin') setAdminModalOpen(true);
    else if (modal === 'sync') setSyncModalOpen(true);
  };

  const closeModal = (modal: 'add' | 'admin' | 'sync') => {
    if (modal === 'add') setAddModalOpen(false);
    else if (modal === 'admin') setAdminModalOpen(false);
    else if (modal === 'sync') setSyncModalOpen(false);
    if (window.history.state?.__bpNav === 'modal' && window.history.state?.modal === modal) {
      window.history.back();
    }
  };

  const isAuthenticated = role === 'admin' || role === 'viewer';

  useEffect(() => {
    if (!isAuthenticated) return;

    if (window.history.state?.__bpNav !== 'home') {
      window.history.replaceState({ __bpNav: 'sentinel' }, '');
      window.history.pushState({ __bpNav: 'home' }, '');
    }

    let gestureActivated = false;
    const ensureGestureGuard = () => {
      if (gestureActivated) return;
      gestureActivated = true;
      if (window.history.state?.__bpNav === 'home' && !window.history.state?.activated) {
        window.history.pushState({ __bpNav: 'home', activated: true }, '');
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      const nav = event.state?.__bpNav;
      if (nav === 'lightbox') return;

      if (nav === 'drawer') {
        if (event.state?.recordId) {
          setSelectedId(event.state.recordId);
        }
        setAddModalOpen(false);
        setAdminModalOpen(false);
        setSyncModalOpen(false);
        return;
      }

      if (nav === 'modal') {
        setSelectedId(null);
        setAddModalOpen(event.state?.modal === 'add');
        setAdminModalOpen(event.state?.modal === 'admin');
        setSyncModalOpen(event.state?.modal === 'sync');
        return;
      }

      if (nav === 'home') {
        setSelectedId(null);
        setAddModalOpen(false);
        setAdminModalOpen(false);
        setSyncModalOpen(false);
        return;
      }

      // Homepage back-button guard: stay on homepage when Back is pressed at root
      setSelectedId(null);
      setAddModalOpen(false);
      setAdminModalOpen(false);
      setSyncModalOpen(false);
      window.history.pushState({ __bpNav: 'home', activated: gestureActivated }, '');
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pointerdown', ensureGestureGuard, { passive: true, once: true });
    window.addEventListener('keydown', ensureGestureGuard, { passive: true, once: true });

    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pointerdown', ensureGestureGuard);
      window.removeEventListener('keydown', ensureGestureGuard);
    };
  }, [isAuthenticated]);

  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = records.filter((r) => {
      if (statusFilter === 'MISSING_PROFILES') {
        const p = r.profiles || {};
        if (p.linkedin || p.facebook || p.instagram || p.google) return false;
      } else if (statusFilter !== 'ALL' && r.status !== statusFilter) {
        return false;
      }

      if (forFilter !== 'ALL') {
        const fp = r.forPerson || 'Both';
        if (forFilter === 'Both' && fp !== 'Both') return false;
        if (forFilter === 'Shweta' && fp !== 'Shweta' && fp !== 'Both') return false;
        if (forFilter === 'Suchita' && fp !== 'Suchita' && fp !== 'Both') return false;
      }

      if (!q) return true;
      const aiSummaryText = r.aiSummary
        ? [
            r.aiSummary.content || '',
            r.aiSummary.overview || '',
            r.aiSummary.educationSummary || '',
            r.aiSummary.experienceSummary || '',
            r.aiSummary.familySummary || '',
            ...(r.aiSummary.abbreviations || []).map(
              (a) => `${a.short} ${a.fullForm} ${a.context}`
            ),
          ].join(' ')
        : '';
      const historyText = (r.statusHistory || []).map((h) => h.note || '').join(' ');
      const haystack = [
        r.name,
        r.gender,
        r.dob,
        r.age !== null ? `${r.age} ${r.age} yrs` : '',
        r.pob,
        r.tob,
        r.height,
        r.maritalStatus,
        r.education,
        r.workExperience,
        r.salary || '',
        r.address,
        r.mobile,
        r.gotrasToAvoid,
        r.father,
        r.mother,
        r.sibling,
        r.preference,
        r.moreInfo || '',
        r.notes,
        r.rawText,
        r.forPerson,
        r.status,
        historyText,
        aiSummaryText,
      ]
        .join(' ')
        .toLowerCase();

      // Match all space-separated search terms anywhere across biodata, notes & AI summary
      const tokens = q.split(/\s+/).filter(Boolean);
      return tokens.every((tok) => haystack.includes(tok));
    });

    return [...list].sort((a, b) => {
      const aNotReq = a.status === 'Not Required' ? 1 : 0;
      const bNotReq = b.status === 'Not Required' ? 1 : 0;
      if (aNotReq !== bNotReq) return aNotReq - bNotReq;

      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'age-asc') return (a.age ?? 999) - (b.age ?? 999);
      if (sortMode === 'age-desc') return (b.age ?? -1) - (a.age ?? -1);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [records, statusFilter, forFilter, searchQuery, sortMode]);

  const selectedRecord = useMemo(
    () => records.find((r) => r.id === selectedId) || null,
    [records, selectedId]
  );

  if (role === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (role === 'none') {
    return <AccessGate onAuthenticated={handleRoleChange} />;
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 overflow-x-clip">
      {/* Minimal, Clean Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3.5 sm:px-5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold text-slate-900 leading-tight truncate">
                Biodata Portal
              </h1>
              {isAdmin && (
                <div className="flex items-center gap-2 text-[11px] text-slate-500">
                  <button
                    onClick={() => openModal('sync')}
                    className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline cursor-pointer"
                  >
                    <Cloud className="w-3 h-3" />
                    Sheet Sync
                  </button>
                  {syncConfig?.spreadsheetUrl && (
                    <a
                      href={syncConfig.spreadsheetUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="hidden sm:inline-flex items-center gap-0.5 text-indigo-600 hover:underline font-medium"
                    >
                      Open Sheet <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {isAdmin && activeSection === 'grooms' && (
              <>
                <a
                  href="/api/export/csv"
                  className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </a>
                <button
                  onClick={() => openModal('add')}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-700 shadow-xs cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add</span>
                </button>
              </>
            )}

            <button
              onClick={() => openModal('admin')}
              title={isAdmin ? 'Admin Mode Active' : 'Admin Login'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                isAdmin
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-slate-200 bg-slate-50 text-slate-400 hover:text-slate-700'
              }`}
            >
              {isAdmin ? (
                <>
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline">Admin</span>
                </>
              ) : (
                <Lock className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>

        {/* Clean 2-Tab Navigation */}
        <div className="max-w-6xl mx-auto px-3.5 sm:px-5 pb-2.5">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100/90 border border-slate-200/70">
            <button
              onClick={() => setActiveSection('grooms')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeSection === 'grooms'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              Profiles ({summary.total})
            </button>
            <button
              onClick={() => setActiveSection('our-biodatas')}
              className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                activeSection === 'our-biodatas'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              Shweta &amp; Suchita
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-5 pt-4 pb-20 sm:pb-10 space-y-4">
        {activeSection === 'our-biodatas' ? (
          <OurBiodatasSection
            profiles={familyProfiles}
            isAdmin={isAdmin}
            onUpdated={(updated) =>
              setFamilyProfiles((prev) =>
                prev.map((p) => (p.id === updated.id ? updated : p))
              )
            }
            onToast={showToast}
          />
        ) : (
          <>
            {/* DESKTOP-ONLY Admin Status Overview (Hidden on mobile & hidden for viewers!) */}
            {isAdmin && (
              <section className="hidden md:grid md:grid-cols-4 lg:grid-cols-7 gap-2.5">
                <MiniStatCard
                  label="All"
                  value={summary.total}
                  dotClass="bg-slate-500"
                  active={statusFilter === 'ALL'}
                  onClick={() => setStatusFilter('ALL')}
                />
                {STATUS_OPTIONS.map((st) => {
                  const style = STATUS_STYLES[st];
                  return (
                    <MiniStatCard
                      key={st}
                      label={STATUS_SHORT_LABELS[st]}
                      value={getStatusCount(summary, st)}
                      dotClass={style.dot}
                      active={statusFilter === st}
                      onClick={() => setStatusFilter(statusFilter === st ? 'ALL' : st)}
                    />
                  );
                })}
              </section>
            )}

            {/* Compact Search + Inline Filter Pills (Shows Status Color + Text Label Here!) */}
            <section className="bg-white rounded-2xl border border-slate-200 p-3 shadow-2xs space-y-2.5">
              <div className="flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search anything (name, job, family, gotra, notes...)"
                    className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-indigo-400"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  aria-label="Sort profiles"
                  className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-base sm:text-sm font-medium text-slate-700 focus:outline-none focus:border-indigo-400"
                >
                  <option value="newest">Newest</option>
                  <option value="name">A–Z</option>
                  <option value="age-asc">Youngest</option>
                  <option value="age-desc">Oldest</option>
                </select>

                <div className="hidden md:inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-100/70">
                  <button
                    onClick={() => setDesktopView('cards')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      desktopView === 'cards' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" /> Cards
                  </button>
                  <button
                    onClick={() => setDesktopView('table')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                      desktopView === 'table' ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" /> Table
                  </button>
                </div>
              </div>

              {/* Row 1: For Shweta / For Suchita / Both */}
              <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t border-slate-100">
                {(
                  [
                    ['ALL', 'All'],
                    ['Shweta', 'For Shweta'],
                    ['Suchita', 'For Suchita'],
                    ['Both', 'For Both'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    onClick={() => setForFilter(val)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      forFilter === val
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Row 2: Color-Keyed Status Filters (Text lives here in filters, cards show clean color only!) */}
              <div className="flex items-center gap-1.5 flex-wrap pt-1.5 border-t border-slate-100">
                {STATUS_OPTIONS.map((st) => {
                  const style = STATUS_STYLES[st];
                  const active = statusFilter === st;
                  const count = getStatusCount(summary, st);
                  return (
                    <button
                      key={st}
                      onClick={() => setStatusFilter(active ? 'ALL' : st)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                        active ? style.pillActive : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${active ? 'bg-white' : style.dot}`}
                      />
                      <span>{STATUS_SHORT_LABELS[st]}</span>
                      {count > 0 && (
                        <span className={`text-[11px] ${active ? 'opacity-90' : 'text-slate-400'}`}>
                          {count}
                        </span>
                      )}
                    </button>
                  );
                })}
                {isAdmin && summary.missingProfiles > 0 && (
                  <button
                    onClick={() =>
                      setStatusFilter(
                        statusFilter === 'MISSING_PROFILES' ? 'ALL' : 'MISSING_PROFILES'
                      )
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                      statusFilter === 'MISSING_PROFILES'
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'bg-white text-violet-700 border-violet-200'
                    }`}
                  >
                    No Links ({summary.missingProfiles})
                  </button>
                )}
              </div>
            </section>

            {/* Profiles Display */}
            {loading ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Loading profiles...
              </div>
            ) : error ? (
              <div className="bg-rose-50 rounded-2xl border border-rose-200 p-6 text-center text-sm text-rose-700">
                {error}
              </div>
            ) : filteredRecords.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
                <FileText className="w-9 h-9 text-slate-300 mx-auto" />
                <h3 className="text-base font-bold text-slate-800">No profiles found</h3>
                <p className="text-sm text-slate-500">
                  {records.length === 0
                    ? 'No biodatas added yet.'
                    : 'Try clearing your search or filter.'}
                </p>
                {isAdmin && records.length === 0 && (
                  <button
                    onClick={() => openModal('add')}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" /> Add First Biodata
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* DESKTOP TABLE VIEW (md+ when Table selected) */}
                {desktopView === 'table' && (
                  <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4">Person</th>
                            <th className="py-3 px-4">Education &amp; Work</th>
                            <th className="py-3 px-4">Location &amp; Contact</th>
                            {isAdmin && <th className="py-3 px-4">Profiles &amp; Photos</th>}
                            <th className="py-3 px-4">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredRecords.map((r) => {
                            const photoCount = r.photos?.length || 0;
                            const isNotRequired = r.status === 'Not Required';
                            return (
                              <tr
                                key={r.id}
                                onClick={() => openDrawer(r.id, 'biodata')}
                                className={`hover:bg-indigo-50/30 transition-colors cursor-pointer ${
                                  isNotRequired ? 'opacity-65 bg-slate-50/50' : ''
                                }`}
                              >
                                <td className="py-3.5 px-4 align-top min-w-[190px]">
                                  <div
                                    className={`font-bold text-slate-900 ${
                                      isNotRequired
                                        ? 'line-through decoration-rose-500/80 decoration-2'
                                        : ''
                                    }`}
                                  >
                                    {r.name}
                                  </div>
                                  <div className="text-xs text-slate-600 mt-0.5">
                                    {[r.age !== null ? `${r.age} yrs` : '', r.height]
                                      .filter(Boolean)
                                      .join(' • ')}
                                  </div>
                                  <div className="mt-1.5">
                                    <ForPersonBadge value={r.forPerson} />
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 align-top max-w-[280px]">
                                  <div className="text-sm font-medium text-slate-800 line-clamp-2">
                                    {r.education || '—'}
                                  </div>
                                  {r.workExperience && (
                                    <div className="text-xs text-slate-500 mt-1 line-clamp-2">
                                      {r.workExperience}
                                    </div>
                                  )}
                                  {r.salary && (
                                    <div className="text-xs font-semibold text-emerald-700 mt-1">
                                      {r.salary}
                                    </div>
                                  )}
                                </td>
                                <td className="py-3.5 px-4 align-top max-w-[230px]">
                                  <div className="text-xs text-slate-700 line-clamp-2">
                                    {getDisplayLocation(r) || '—'}
                                  </div>
                                  {r.mobile && (
                                    <div className="mt-1.5 flex items-center gap-1.5">
                                      <span className="text-xs font-mono text-slate-700 truncate max-w-[165px]">
                                        {r.mobile}
                                      </span>
                                      <button
                                        onClick={(e) => handleCopyMobile(e, r.id, r.mobile)}
                                        className="p-1 rounded text-slate-400 hover:text-indigo-600 cursor-pointer"
                                      >
                                        {copiedId === r.id ? (
                                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                      </button>
                                    </div>
                                  )}
                                </td>
                                {isAdmin && (
                                  <td className="py-3.5 px-4 align-top">
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      {PLATFORMS.map((platform) => {
                                        const url = r.profiles?.[platform];
                                        const meta = PLATFORM_META[platform];
                                        if (url) {
                                          return (
                                            <a
                                              key={platform}
                                              href={url.startsWith('http') ? url : `https://${url}`}
                                              target="_blank"
                                              rel="noreferrer"
                                              onClick={(e) => e.stopPropagation()}
                                              className={`w-7 h-7 rounded-lg border flex items-center justify-center ${meta.activeClass}`}
                                            >
                                              <PlatformIcon platform={platform} className="w-3.5 h-3.5" />
                                            </a>
                                          );
                                        }
                                        return (
                                          <button
                                            key={platform}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              openDrawer(r.id, 'finder');
                                            }}
                                            className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer ${meta.inactiveClass}`}
                                          >
                                            <PlatformIcon platform={platform} className="w-3.5 h-3.5" />
                                          </button>
                                        );
                                      })}
                                      {photoCount > 0 && (
                                        <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                          <Camera className="w-3 h-3" /> {photoCount}
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                )}
                                <td className="py-3.5 px-4 align-top">
                                  <div className="flex items-center gap-2">
                                    {isAdmin ? (
                                      <>
                                        <StatusSelect
                                          compact
                                          value={r.status}
                                          onChange={(next) => handleQuickStatus(r.id, next)}
                                        />
                                        <button
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            openDrawer(r.id, 'finder');
                                          }}
                                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold cursor-pointer"
                                        >
                                          <Search className="w-3 h-3" /> Find
                                        </button>
                                      </>
                                    ) : (
                                      <StatusPill value={r.status} />
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* ULTRA-MINIMAL MOBILE-FIRST CARDS (Color-only status indicator on card; zero clutter!) */}
                <div
                  className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 ${
                    desktopView === 'table' ? 'md:hidden' : ''
                  }`}
                >
                  {filteredRecords.map((r) => {
                    const statusStyle = STATUS_STYLES[r.status] || STATUS_STYLES.New;
                    const photoCount = r.photos?.length || 0;
                    const coverPhoto = r.photos?.[0];
                    const isNotRequired = r.status === 'Not Required';
                    const cardLocation = getDisplayLocation(r);

                    return (
                      <div
                        key={r.id}
                        onClick={() => openDrawer(r.id, 'biodata')}
                        className={`relative overflow-hidden bg-white rounded-2xl border pl-4 pr-4 py-3.5 shadow-2xs hover:shadow-md hover:border-indigo-300 active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between h-full ${
                          isNotRequired
                            ? 'border-rose-200/80 opacity-65 hover:opacity-90'
                            : 'border-slate-200'
                        }`}
                      >
                        {/* Clean Status Color Accent Bar on Left Edge */}
                        <span
                          aria-hidden="true"
                          className={`absolute left-0 top-0 bottom-0 w-1.5 ${statusStyle.bar}`}
                        />

                        {/* Diagonal Red Strike-Through Line for Not Required Cards */}
                        {isNotRequired && (
                          <svg
                            aria-hidden="true"
                            viewBox="0 0 100 100"
                            preserveAspectRatio="none"
                            className="pointer-events-none absolute inset-0 w-full h-full z-10"
                          >
                            <line
                              x1="0"
                              y1="0"
                              x2="100"
                              y2="100"
                              stroke="#ef4444"
                              strokeOpacity="0.65"
                              strokeWidth="2.5"
                              vectorEffect="non-scaling-stroke"
                            />
                          </svg>
                        )}

                        <div className="space-y-2 flex-1">
                          {/* Top Row: Optional Cover Photo + Name + Clean Status Color Dot */}
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="flex items-start gap-3 min-w-0">
                              {coverPhoto && (
                                <img
                                  src={`/api/photos/${encodeURIComponent(coverPhoto.id)}`}
                                  alt={r.name}
                                  className="w-11 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                              )}
                              <div className="min-w-0">
                                <h3 className="text-base font-bold text-slate-900 leading-snug truncate">
                                  {r.name}
                                </h3>
                                <p className="text-xs sm:text-sm text-slate-600 mt-0.5 font-medium line-clamp-2">
                                  {[
                                    r.age !== null ? `${r.age} yrs` : '',
                                    r.height,
                                    r.salary,
                                  ]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </p>
                              </div>
                            </div>

                            {/* Status Color Indicator ONLY */}
                            <div className="flex items-center gap-2 shrink-0 pt-1">
                              {isAdmin && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openDrawer(r.id, 'finder');
                                  }}
                                  title="Open Profile Finder"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-[11px] font-bold cursor-pointer"
                                >
                                  <Search className="w-3 h-3" /> Find
                                </button>
                              )}
                              <StatusColorDot value={r.status} />
                            </div>
                          </div>

                          {/* Concise Education / Work */}
                          {(r.education || r.workExperience) && (
                            <div className="text-sm text-slate-800 leading-snug">
                              {r.education && (
                                <div className="font-medium line-clamp-1">{r.education}</div>
                              )}
                              {r.workExperience && (
                                <div className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                                  {r.workExperience}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bottom Compact Meta Row: City + For Tag (+ Photo count if any) */}
                        <div className="flex items-center justify-between gap-2 pt-2.5 text-xs text-slate-500">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {cardLocation && (
                              <>
                                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="truncate">{cardLocation}</span>
                              </>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {photoCount > 0 && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                                <Camera className="w-3 h-3 text-indigo-500" />
                                {photoCount}
                              </span>
                            )}
                            <ForPersonBadge value={r.forPerson} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </>
        )}
      </main>

      {/* Modals & Drawers */}
      <AdminLoginModal
        open={adminModalOpen}
        role={role}
        onClose={() => closeModal('admin')}
        onRoleChanged={handleRoleChange}
      />

      {isAdmin && (
        <AddBiodataModal
          open={addModalOpen}
          onClose={() => closeModal('add')}
          onCreated={handleCreated}
        />
      )}

      <DetailDrawer
        record={selectedRecord}
        isAdmin={isAdmin}
        initialTab={drawerTab}
        onClose={closeDrawer}
        onUpdated={handleRecordUpdated}
        onDeleted={handleRecordDeleted}
        onToast={showToast}
      />

      {isAdmin && (
        <DriveSyncModal
          open={syncModalOpen}
          config={syncConfig}
          appsScriptTemplate={appsScriptTemplate}
          onClose={() => closeModal('sync')}
          onConfigUpdated={setSyncConfig}
          onPulled={(nextRecords, nextSummary, updatedCount) => {
            setRecords(nextRecords);
            setSummary(nextSummary);
            showToast(
              updatedCount > 0
                ? `Pulled ${updatedCount} update${updatedCount === 1 ? '' : 's'} from Google Sheet`
                : 'Already up to date with Google Sheet'
            );
          }}
          onToast={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 sm:left-auto sm:translate-x-0 sm:right-5 z-50 bg-slate-900 text-white text-xs sm:text-sm font-medium px-4 py-3 rounded-2xl shadow-xl flex items-center gap-2 max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

const MiniStatCard: React.FC<{
  label: string;
  value: number;
  dotClass: string;
  active: boolean;
  onClick: () => void;
}> = ({ label, value, dotClass, active, onClick }) => (
  <button
    onClick={onClick}
    className={`text-left rounded-2xl border px-3.5 py-3 transition-all cursor-pointer shadow-2xs ${
      active
        ? 'border-indigo-500 ring-2 ring-indigo-500/20 bg-indigo-50/40'
        : 'bg-white border-slate-200 hover:border-slate-300'
    }`}
  >
    <div className="flex items-center gap-1.5">
      <span className={`w-2 h-2 rounded-full ${dotClass}`} />
      <span className="text-xs font-semibold text-slate-600 truncate">{label}</span>
    </div>
    <div className="text-xl font-bold text-slate-900 mt-1">{value}</div>
  </button>
);

export default App;
