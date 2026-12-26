import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  Share2,
  Link2,
  AlertTriangle,
} from 'lucide-react';
import { api } from './api';
import { findFlaggedGotras } from './utils/gotraFlags';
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

function getSharedProfileIdFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('profile')?.trim();
    if (fromQuery) return fromQuery;
    const pathMatch = window.location.pathname.match(/^\/profile\/([^/]+)$/);
    if (pathMatch?.[1]) return decodeURIComponent(pathMatch[1]);
  } catch {
    // ignore URL parsing errors
  }
  return null;
}

function getCleanBaseUrl(): string {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('profile');
    if (/^\/profile\/[^/]+$/.test(url.pathname)) {
      url.pathname = '/';
    }
    return `${url.pathname}${url.search}${url.hash}` || '/';
  } catch {
    return '/';
  }
}

function buildProfileShareUrl(recordId: string): string {
  const url = new URL('/', window.location.origin);
  url.searchParams.set('profile', recordId);
  return url.toString();
}

const WhatsAppIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m5.81 13.99c-.25.7-1.44 1.34-1.99 1.42-.51.08-1.16.11-1.87-.12-.43-.14-.99-.32-1.7-.63-2.99-1.29-4.94-4.31-5.09-4.51-.15-.2-1.22-1.62-1.22-3.09 0-1.47.77-2.2 1.04-2.5.27-.3.6-.37.8-.37h.58c.19 0 .44-.07.69.52.25.6.85 2.07.92 2.22.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.38-.45.51-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.02 2.1 1.33 2.4 1.48.3.15.47.12.65-.08.17-.2.75-.87.95-1.17.2-.3.4-.25.67-.15.27.1 1.74.82 2.04.97.3.15.5.22.57.35.08.12.08.72-.17 1.42z" />
  </svg>
);

export function App() {
  const pendingSharedProfileIdRef = useRef<string | null>(getSharedProfileIdFromUrl());
  const longPressTimerRef = useRef<number | null>(null);
  const longPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const longPressTriggeredRef = useRef(false);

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
  const [shareSheetRecordId, setShareSheetRecordId] = useState<string | null>(null);
  const [shareLinkCopied, setShareLinkCopied] = useState(false);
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
    setShareSheetRecordId(null);
    if (nextRole === 'none') {
      setRecords([]);
      setFamilyProfiles([]);
      setSelectedId(null);
      setSyncConfig(null);
      setActiveSection('grooms');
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

  const openDrawer = useCallback((id: string, tab: DrawerTab = 'biodata') => {
    const currNav = window.history.state?.__bpNav;
    if (currNav === 'drawer' || currNav === 'modal') {
      window.history.replaceState({ __bpNav: 'drawer', recordId: id }, '');
    } else {
      window.history.pushState({ __bpNav: 'drawer', recordId: id }, '');
    }
    setShareSheetRecordId(null);
    setSelectedId(id);
    setDrawerTab(tab);
  }, []);

  const closeDrawer = () => {
    setSelectedId(null);
    const currNav = window.history.state?.__bpNav;
    if (currNav === 'drawer') {
      window.history.back();
    } else if (currNav === 'lightbox') {
      window.history.go(-2);
    }
  };

  const switchSection = (next: 'grooms' | 'our-biodatas') => {
    if (next === activeSection) return;
    setActiveSection(next);
    if (next === 'our-biodatas') {
      if (window.history.state?.__bpNav !== 'our-biodatas') {
        window.history.pushState({ __bpNav: 'our-biodatas' }, '');
      }
    } else {
      if (window.history.state?.__bpNav === 'our-biodatas') {
        window.history.back();
      }
    }
  };

  const openModal = (modal: 'add' | 'admin' | 'sync' | 'share', shareRecordId?: string) => {
    const currNav = window.history.state?.__bpNav;
    const statePayload = {
      __bpNav: 'modal',
      modal,
      ...(shareRecordId ? { shareRecordId } : {}),
    };
    if (currNav === 'modal') {
      window.history.replaceState(statePayload, '');
    } else {
      window.history.pushState(statePayload, '');
    }
    setAddModalOpen(modal === 'add');
    setAdminModalOpen(modal === 'admin');
    setSyncModalOpen(modal === 'sync');
    setShareSheetRecordId(modal === 'share' ? shareRecordId || null : null);
    setShareLinkCopied(false);
  };

  const closeModal = (modal: 'add' | 'admin' | 'sync' | 'share') => {
    if (modal === 'add') setAddModalOpen(false);
    else if (modal === 'admin') setAdminModalOpen(false);
    else if (modal === 'sync') setSyncModalOpen(false);
    else if (modal === 'share') setShareSheetRecordId(null);
    if (window.history.state?.__bpNav === 'modal' && window.history.state?.modal === modal) {
      window.history.back();
    }
  };

  const cancelCardLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressStartRef.current = null;
  };

  useEffect(() => {
    return () => {
      if (longPressTimerRef.current !== null) {
        window.clearTimeout(longPressTimerRef.current);
      }
    };
  }, []);

  const handleCardPointerDown = (e: React.PointerEvent, record: BiodataRecord) => {
    longPressTriggeredRef.current = false;
    if (!isAdmin) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, a, select, input, textarea')) return;

    cancelCardLongPress();
    longPressStartRef.current = { x: e.clientX, y: e.clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressStartRef.current = null;
      longPressTriggeredRef.current = true;
      try {
        navigator.vibrate?.(15);
      } catch {
        // ignore vibrate failures
      }
      openModal('share', record.id);
    }, 500);
  };

  const handleCardPointerMove = (e: React.PointerEvent) => {
    const start = longPressStartRef.current;
    if (!start) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 10) {
      cancelCardLongPress();
    }
  };

  const isAuthenticated = role === 'admin' || role === 'viewer';

  useEffect(() => {
    if (!isAuthenticated) return;

    const cleanUrl = getCleanBaseUrl();
    window.history.replaceState({ __bpNav: 'root-guard' }, '', cleanUrl);
    window.history.pushState({ __bpNav: 'home', guarded: false }, '', cleanUrl);

    let guardRaf: number | null = null;
    let guardTimer: number | null = null;
    let userGestureArmed = false;

    const cancelPendingGuard = () => {
      if (guardRaf !== null) {
        window.cancelAnimationFrame(guardRaf);
        guardRaf = null;
      }
      if (guardTimer !== null) {
        window.clearTimeout(guardTimer);
        guardTimer = null;
      }
    };

    // Upgrade the root guard on the first real user gesture (capture phase click/keydown)
    // so Chromium's history manipulation intervention never skips root-guard on Back.
    const armGestureGuard = () => {
      if (window.history.state?.__bpNav === 'home' && !window.history.state?.guarded) {
        userGestureArmed = true;
        window.history.replaceState({ __bpNav: 'root-guard' }, '', cleanUrl);
        window.history.pushState({ __bpNav: 'home', guarded: true }, '', cleanUrl);
        window.removeEventListener('click', armGestureGuard, true);
        window.removeEventListener('keydown', armGestureGuard, true);
      }
    };

    const handlePopState = (event: PopStateEvent) => {
      cancelPendingGuard();
      const nav = event.state?.__bpNav;
      if (nav === 'lightbox') return;

      if (nav === 'drawer') {
        setActiveSection('grooms');
        if (event.state?.recordId) {
          setSelectedId(event.state.recordId);
        }
        setAddModalOpen(false);
        setAdminModalOpen(false);
        setSyncModalOpen(false);
        setShareSheetRecordId(null);
        return;
      }

      if (nav === 'modal') {
        setSelectedId(null);
        setAddModalOpen(event.state?.modal === 'add');
        setAdminModalOpen(event.state?.modal === 'admin');
        setSyncModalOpen(event.state?.modal === 'sync');
        setShareSheetRecordId(
          event.state?.modal === 'share' ? event.state?.shareRecordId || null : null
        );
        return;
      }

      if (nav === 'our-biodatas') {
        setActiveSection('our-biodatas');
        setSelectedId(null);
        setAddModalOpen(false);
        setAdminModalOpen(false);
        setSyncModalOpen(false);
        setShareSheetRecordId(null);
        return;
      }

      if (nav === 'home') {
        setActiveSection('grooms');
        setSelectedId(null);
        setAddModalOpen(false);
        setAdminModalOpen(false);
        setSyncModalOpen(false);
        setShareSheetRecordId(null);
        return;
      }

      // Root back-button guard: stay cleanly on Profiles tab without mutating history
      // synchronously inside popstate (which causes mobile Chrome/Safari to hang/freeze).
      setActiveSection('grooms');
      setSelectedId(null);
      setAddModalOpen(false);
      setAdminModalOpen(false);
      setSyncModalOpen(false);
      setShareSheetRecordId(null);

      guardRaf = window.requestAnimationFrame(() => {
        guardRaf = null;
        guardTimer = window.setTimeout(() => {
          guardTimer = null;
          const curr = window.history.state?.__bpNav;
          if (curr === 'root-guard') {
            window.history.go(1);
          } else if (!curr) {
            window.history.pushState({ __bpNav: 'home', guarded: userGestureArmed }, '', cleanUrl);
          }
        }, 0);
      });
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('click', armGestureGuard, { capture: true, passive: true });
    window.addEventListener('keydown', armGestureGuard, { capture: true, passive: true });

    return () => {
      cancelPendingGuard();
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('click', armGestureGuard, true);
      window.removeEventListener('keydown', armGestureGuard, true);
    };
  }, [isAuthenticated]);

  // Open shared profile directly on Biodata tab once authenticated and records have loaded
  useEffect(() => {
    if (!isAuthenticated || loading || error) return;
    const targetId = pendingSharedProfileIdRef.current;
    if (!targetId) return;
    pendingSharedProfileIdRef.current = null;

    const match = records.find((r) => r.id === targetId);
    if (match) {
      setActiveSection('grooms');
      openDrawer(match.id, 'biodata');
    } else {
      showToast('Shared profile not found');
    }
  }, [isAuthenticated, loading, error, records, openDrawer]);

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
      const externalSummaryText = r.externalSummary
        ? [
            r.externalSummary.title || '',
            r.externalSummary.subjectName || '',
            r.externalSummary.subtitle || '',
            r.externalSummary.overview || '',
            ...(r.externalSummary.badges || []).map((b) => b.label),
            ...(r.externalSummary.proofLinks || []).map((l) => `${l.label} ${l.note || ''}`),
            ...(r.externalSummary.sections || []).map((s) =>
              [
                s.title,
                s.summary || '',
                ...(s.keyValues || []).map((kv) => `${kv.label} ${kv.value}`),
                ...(s.bullets || []),
                ...(s.checklist || []).map((c) => `${c.text} ${c.detail || ''}`),
                ...(s.table ? [s.table.caption || '', ...s.table.headers, ...s.table.rows.flat()] : []),
              ].join(' ')
            ),
          ].join(' ')
        : '';
      const externalDocsText = (r.externalDocs || [])
        .map((d) => `${d.label || ''} ${d.name || ''}`)
        .join(' ');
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
        externalSummaryText,
        externalDocsText,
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

  const shareSheetRecord = useMemo(
    () =>
      isAdmin && shareSheetRecordId
        ? records.find((r) => r.id === shareSheetRecordId) || null
        : null,
    [isAdmin, records, shareSheetRecordId]
  );

  const hasModalOverlay = Boolean(
    selectedRecord || addModalOpen || adminModalOpen || syncModalOpen || shareSheetRecord
  );

  useEffect(() => {
    document.body.style.overflow = hasModalOverlay ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [hasModalOverlay]);

  const handleCopyShareProfileLink = (record: BiodataRecord) => {
    const shareUrl = buildProfileShareUrl(record.id);
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setShareLinkCopied(true);
    showToast(`Profile link copied for ${record.name}`);
    setTimeout(() => setShareLinkCopied(false), 1800);
  };

  const handleNativeShareProfileLink = async (record: BiodataRecord) => {
    const shareUrl = buildProfileShareUrl(record.id);
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${record.name} — Biodata`,
          text: `View ${record.name}'s biodata on Biodata Portal`,
          url: shareUrl,
        });
        closeModal('share');
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyShareProfileLink(record);
  };

  const handleWhatsAppShareProfileLink = (record: BiodataRecord) => {
    const shareUrl = buildProfileShareUrl(record.id);
    const msg = `View ${record.name}'s biodata:\n${shareUrl}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
    closeModal('share');
  };

  if (role === 'checking') {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <Loader2 className="w-7 h-7 text-indigo-600 animate-spin" />
      </div>
    );
  }

  if (role === 'none') {
    return (
      <AccessGate
        onAuthenticated={handleRoleChange}
        hasSharedProfile={Boolean(pendingSharedProfileIdRef.current)}
      />
    );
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
              onClick={() => switchSection('grooms')}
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
              onClick={() => switchSection('our-biodatas')}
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
                            const flaggedGotras = findFlaggedGotras(r.gotrasToAvoid, familyProfiles);
                            return (
                              <tr
                                key={r.id}
                                onPointerDown={(e) => handleCardPointerDown(e, r)}
                                onPointerMove={handleCardPointerMove}
                                onPointerUp={cancelCardLongPress}
                                onPointerLeave={cancelCardLongPress}
                                onPointerCancel={cancelCardLongPress}
                                onContextMenu={(e) => {
                                  if (isAdmin) e.preventDefault();
                                }}
                                onClick={() => {
                                  if (longPressTriggeredRef.current) {
                                    longPressTriggeredRef.current = false;
                                    return;
                                  }
                                  openDrawer(r.id, 'biodata');
                                }}
                                className={`hover:bg-indigo-50/30 transition-colors cursor-pointer ${
                                  isAdmin ? 'select-none' : ''
                                } ${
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
                                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                    <ForPersonBadge value={r.forPerson} />
                                    {flaggedGotras.length > 0 && (
                                      <span
                                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-800 border border-red-300"
                                        title={`Matches family gotra: ${flaggedGotras.join(', ')}`}
                                      >
                                        <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />
                                        Gotra: {flaggedGotras.join(', ')}
                                      </span>
                                    )}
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
                    const flaggedGotras = findFlaggedGotras(r.gotrasToAvoid, familyProfiles);

                    return (
                      <div
                        key={r.id}
                        onPointerDown={(e) => handleCardPointerDown(e, r)}
                        onPointerMove={handleCardPointerMove}
                        onPointerUp={cancelCardLongPress}
                        onPointerLeave={cancelCardLongPress}
                        onPointerCancel={cancelCardLongPress}
                        onContextMenu={(e) => {
                          if (isAdmin) e.preventDefault();
                        }}
                        style={isAdmin ? { WebkitTouchCallout: 'none' } : undefined}
                        onClick={() => {
                          if (longPressTriggeredRef.current) {
                            longPressTriggeredRef.current = false;
                            return;
                          }
                          openDrawer(r.id, 'biodata');
                        }}
                        className={`relative overflow-hidden bg-white rounded-2xl border pl-4 pr-4 py-3.5 shadow-2xs hover:shadow-md hover:border-indigo-300 active:scale-[0.99] transition-all cursor-pointer flex flex-col justify-between h-full ${
                          isAdmin ? 'select-none' : ''
                        } ${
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
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap justify-end">
                            {flaggedGotras.length > 0 && (
                              <span
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 border border-red-300 text-[11px] font-bold"
                                title={`Matches family gotra: ${flaggedGotras.join(', ')}`}
                              >
                                <AlertTriangle className="w-3 h-3 text-red-600 shrink-0" />
                                {flaggedGotras.join(', ')}
                              </span>
                            )}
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
        familyProfiles={familyProfiles}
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

      {isAdmin && shareSheetRecord && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/55 backdrop-blur-[1px] p-3 sm:p-4"
          onClick={() => closeModal('share')}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
          >
            <div className="px-4 py-3.5 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                {shareSheetRecord.photos?.[0] ? (
                  <img
                    src={`/api/photos/${encodeURIComponent(shareSheetRecord.photos[0].id)}`}
                    alt=""
                    draggable={false}
                    className="w-9 h-9 rounded-full object-cover border border-slate-200 shrink-0 pointer-events-none select-none"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                )}
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-slate-900 truncate">
                    {shareSheetRecord.name}
                  </h3>
                  <p className="text-[11px] text-slate-500">Share direct profile link</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => closeModal('share')}
                aria-label="Close"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p className="text-xs text-slate-600 leading-relaxed">
                Share this link with any Admin or Family member. If they aren&apos;t logged in yet,
                they will be prompted to log in and then redirected straight to this biodata.
              </p>

              <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 font-mono truncate">
                <Link2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="truncate">{buildProfileShareUrl(shareSheetRecord.id)}</span>
              </div>

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleNativeShareProfileLink(shareSheetRecord)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer shadow-xs"
                >
                  <Share2 className="w-4 h-4" />
                  Share Profile
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleWhatsAppShareProfileLink(shareSheetRecord)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#25D366] text-white text-xs font-semibold hover:bg-[#1fb858] cursor-pointer shadow-2xs"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    WhatsApp
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyShareProfileLink(shareSheetRecord)}
                    className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-white border border-slate-200 text-slate-800 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                  >
                    {shareLinkCopied ? (
                      <>
                        <Check className="w-4 h-4 text-emerald-600" />
                        Copied!
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-slate-600" />
                        Copy Link
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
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
