import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  X,
  Check,
  Eye,
  Briefcase,
  GraduationCap,
  MapPin,
  Users,
  Sparkles,
  Camera,
  ChevronRight,
  ChevronLeft,
  LayoutGrid,
  Settings,
  Search,
  Info,
} from 'lucide-react';
import type { BiodataRecord, TrackingStatus } from '../types';
import { ForPersonBadge, STATUS_STYLES, StatusPill } from './PlatformIcons';
import type { ViewSettings } from './SettingsModal';

interface SwipeDeckViewProps {
  records: BiodataRecord[];
  isAdmin: boolean;
  statusFilter: string;
  settings: ViewSettings;
  onQuickStatus: (id: string, nextStatus: TrackingStatus) => Promise<void> | void;
  onOpenDrawer: (id: string, tab?: 'biodata' | 'finder') => void;
  onOpenSettings: () => void;
  onSwitchToCards: () => void;
  onToast: (msg: string) => void;
}

interface SwipeHistoryEntry {
  recordId: string;
  recordName: string;
  direction: 'left' | 'right';
  previousStatus: TrackingStatus;
  didMutateStatus: boolean;
}

function getInitials(name: string): string {
  const cleaned = name
    .replace(/^(dr\.?|er\.?|ca\.?|mr\.?|ms\.?|shri\.?)\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const AVATAR_GRADIENTS = [
  'from-indigo-500 to-violet-600',
  'from-sky-500 to-indigo-600',
  'from-emerald-500 to-teal-600',
  'from-violet-500 to-purple-600',
  'from-blue-500 to-cyan-600',
];

function getGradientForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return AVATAR_GRADIENTS[Math.abs(hash) % AVATAR_GRADIENTS.length];
}

export const SwipeDeckView: React.FC<SwipeDeckViewProps> = ({
  records,
  isAdmin,
  statusFilter,
  settings,
  onQuickStatus,
  onOpenDrawer,
  onOpenSettings,
  onSwitchToCards,
  onToast,
}) => {
  // Track swiped record IDs for this session so cards advance cleanly even in Viewer/Skip mode
  const [swipedIds, setSwipedIds] = useState<string[]>([]);
  const [history, setHistory] = useState<SwipeHistoryEntry[]>([]);
  const [photoIdx, setPhotoIdx] = useState(0);

  // Drag / fly-out animation state
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [flyingDir, setFlyingDir] = useState<'left' | 'right' | null>(null);
  const pointerStartRef = useRef<{ x: number; y: number; locked: 'x' | 'y' | null } | null>(null);

  // Build active deck respecting "hideNotRequiredInSwipe" unless user explicitly filtered by Not Required
  const deck = useMemo(() => {
    const swipedSet = new Set(swipedIds);
    return records.filter((r) => {
      if (swipedSet.has(r.id)) return false;
      if (
        settings.hideNotRequiredInSwipe &&
        statusFilter !== 'Not Required' &&
        r.status === 'Not Required'
      ) {
        return false;
      }
      return true;
    });
  }, [records, swipedIds, settings.hideNotRequiredInSwipe, statusFilter]);

  const totalEligible = useMemo(() => {
    return records.filter((r) => {
      if (
        settings.hideNotRequiredInSwipe &&
        statusFilter !== 'Not Required' &&
        r.status === 'Not Required'
      ) {
        return false;
      }
      return true;
    }).length;
  }, [records, settings.hideNotRequiredInSwipe, statusFilter]);

  const currentRecord = deck[0] || null;
  const nextRecord = deck[1] || null;

  useEffect(() => {
    setPhotoIdx(0);
  }, [currentRecord?.id]);

  const performSwipe = useCallback(
    (direction: 'left' | 'right') => {
      if (!currentRecord || flyingDir) return;
      const target = currentRecord;
      setFlyingDir(direction);

      setTimeout(() => {
        let didMutateStatus = false;
        if (isAdmin) {
          if (direction === 'right') {
            if (target.status !== settings.rightSwipeStatus) {
              onQuickStatus(target.id, settings.rightSwipeStatus);
              didMutateStatus = true;
            } else {
              onToast(`✓ ${target.name} (already ${target.status})`);
            }
          } else if (settings.leftSwipeAction === 'not-required') {
            if (target.status !== 'Not Required') {
              onQuickStatus(target.id, 'Not Required');
              didMutateStatus = true;
            } else {
              onToast(`${target.name} → Not R`);
            }
          } else {
            onToast(`Skipped ${target.name}`);
          }
        } else {
          onToast(
            direction === 'right'
              ? `✓ Shortlisted ${target.name} (session)`
              : `Passed ${target.name}`
          );
        }

        setSwipedIds((prev) => (prev.includes(target.id) ? prev : [...prev, target.id]));
        setHistory((prev) => [
          ...prev,
          {
            recordId: target.id,
            recordName: target.name,
            direction,
            previousStatus: target.status,
            didMutateStatus,
          },
        ]);
        setDragX(0);
        setIsDragging(false);
        setFlyingDir(null);
      }, 210);
    },
    [
      currentRecord,
      flyingDir,
      isAdmin,
      onQuickStatus,
      onToast,
      settings.leftSwipeAction,
      settings.rightSwipeStatus,
    ]
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || flyingDir) return;
    const last = history[history.length - 1];
    setHistory((prev) => prev.slice(0, -1));
    setSwipedIds((prev) => prev.filter((id) => id !== last.recordId));

    if (isAdmin && last.didMutateStatus) {
      onQuickStatus(last.recordId, last.previousStatus);
      onToast(`↺ Restored ${last.recordName} → ${last.previousStatus}`);
    } else {
      onToast(`↺ Brought back ${last.recordName}`);
    }
  }, [history, flyingDir, isAdmin, onQuickStatus, onToast]);

  const handleResetDeck = () => {
    setSwipedIds([]);
    setHistory([]);
    setDragX(0);
    setFlyingDir(null);
  };

  // Desktop keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        performSwipe('left');
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        performSwipe('right');
      } else if ((e.key === 'z' || e.key === 'Z') && (e.ctrlKey || e.metaKey || !e.shiftKey)) {
        if (history.length > 0) {
          e.preventDefault();
          handleUndo();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [performSwipe, handleUndo, history.length]);

  // Pointer drag handlers with horizontal-vs-vertical scroll intent locking
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (flyingDir) return;
    // Do not hijack button clicks
    if ((e.target as HTMLElement).closest('button, a')) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, locked: null };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = pointerStartRef.current;
    if (!start || flyingDir) return;

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;

    if (!start.locked) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy)) {
        start.locked = 'x';
        setIsDragging(true);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        } catch {}
      } else {
        start.locked = 'y';
        return;
      }
    }

    if (start.locked === 'x') {
      setDragX(dx);
    }
  };

  const handlePointerEnd = () => {
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    if (!start || start.locked !== 'x') {
      setIsDragging(false);
      return;
    }

    if (dragX > 85) {
      performSwipe('right');
    } else if (dragX < -85) {
      performSwipe('left');
    } else {
      setDragX(0);
      setIsDragging(false);
    }
  };

  const reviewedCount = totalEligible - deck.length;
  const rightProgress = Math.min(1, Math.max(0, (dragX - 24) / 80));
  const leftProgress = Math.min(1, Math.max(0, (-dragX - 24) / 80));

  const rightLabel = isAdmin
    ? settings.rightSwipeStatus === 'Reviewed'
      ? 'SHORTLIST'
      : settings.rightSwipeStatus.split(' ')[0].toUpperCase()
    : 'SHORTLIST';

  const leftLabel =
    isAdmin && settings.leftSwipeAction === 'not-required' ? 'NOT R' : 'SKIP';

  const sessionRightCount = history.filter((h) => h.direction === 'right').length;
  const sessionLeftCount = history.filter((h) => h.direction === 'left').length;

  if (!currentRecord) {
    return (
      <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-7 text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
          <Sparkles className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <h3 className="text-lg font-bold text-slate-900">
            {records.length === 0 ? 'No profiles match your filter' : 'All caught up!'}
          </h3>
          <p className="text-sm text-slate-500">
            {history.length > 0
              ? `You reviewed ${history.length} profile${history.length === 1 ? '' : 's'} in this deck (${sessionRightCount} shortlisted, ${sessionLeftCount} ${leftLabel === 'NOT R' ? 'marked Not R' : 'skipped'}).`
              : 'Try adjusting the filters above or unchecking "Hide Not R" in Settings.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {history.length > 0 && (
            <button
              onClick={handleUndo}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-800 text-xs font-bold hover:bg-amber-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Undo Last
            </button>
          )}
          {swipedIds.length > 0 && (
            <button
              onClick={handleResetDeck}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 cursor-pointer"
            >
              Start Deck Again
            </button>
          )}
          <button
            onClick={onSwitchToCards}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:bg-slate-50 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5" /> List View
          </button>
        </div>
      </div>
    );
  }

  const cardTransform =
    flyingDir === 'right'
      ? 'translateX(420px) rotate(18deg)'
      : flyingDir === 'left'
      ? 'translateX(-420px) rotate(-18deg)'
      : `translateX(${dragX}px) rotate(${dragX * 0.045}deg)`;

  return (
    <div className="max-w-md mx-auto space-y-3">
      {/* Compact Deck Progress Bar */}
      <div className="flex items-center justify-between gap-2 px-1 text-xs">
        <div className="flex items-center gap-2 text-slate-600 font-semibold">
          <span className="px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-bold">
            {Math.min(reviewedCount + 1, totalEligible)} / {totalEligible}
          </span>
          <span className="text-slate-500 hidden sm:inline">
            Swipe right or left • Use ← / → keys
          </span>
          <span className="text-slate-500 sm:hidden">Swipe card left or right</span>
        </div>

        <button
          onClick={onOpenSettings}
          className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-indigo-600 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          <span>Swipe Rules</span>
        </button>
      </div>

      {/* Stacked Hybrid Swipe Stage */}
      <div className="relative h-[535px] sm:h-[560px] select-none">
        {/* Background Peeking Next Card */}
        {nextRecord && (
          <div
            aria-hidden="true"
            className="absolute inset-0 scale-[0.95] translate-y-3 opacity-60 pointer-events-none transition-transform duration-200"
          >
            <HybridProfileCard
              record={nextRecord}
              photoIdx={0}
              isAdmin={isAdmin}
              onPhotoIdxChange={() => {}}
              onOpenDetails={() => {}}
              onOpenFinder={() => {}}
            />
          </div>
        )}

        {/* Active Draggable Card */}
        <div
          key={currentRecord.id}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          style={{
            transform: cardTransform,
            opacity: flyingDir ? 0 : 1,
            transition: isDragging
              ? 'none'
              : 'transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease',
            touchAction: 'pan-y',
          }}
          className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing"
        >
          {/* Right Swipe Stamp */}
          {(rightProgress > 0.05 || flyingDir === 'right') && (
            <div
              style={{ opacity: flyingDir === 'right' ? 1 : rightProgress }}
              className="pointer-events-none absolute top-5 left-5 z-30 -rotate-12 px-3.5 py-1.5 rounded-xl border-2 border-emerald-400 bg-emerald-600/95 text-white text-sm font-black tracking-widest shadow-lg"
            >
              ✓ {rightLabel}
            </div>
          )}

          {/* Left Swipe Stamp */}
          {(leftProgress > 0.05 || flyingDir === 'left') && (
            <div
              style={{ opacity: flyingDir === 'left' ? 1 : leftProgress }}
              className="pointer-events-none absolute top-5 right-5 z-30 rotate-12 px-3.5 py-1.5 rounded-xl border-2 border-rose-400 bg-rose-600/95 text-white text-sm font-black tracking-widest shadow-lg"
            >
              ✕ {leftLabel}
            </div>
          )}

          <HybridProfileCard
            record={currentRecord}
            photoIdx={photoIdx}
            isAdmin={isAdmin}
            onPhotoIdxChange={setPhotoIdx}
            onOpenDetails={() => onOpenDrawer(currentRecord.id, 'biodata')}
            onOpenFinder={() => onOpenDrawer(currentRecord.id, 'finder')}
          />
        </div>
      </div>

      {/* Family-Friendly Action Dock */}
      <div className="pt-2 pb-1 flex items-center justify-center gap-3 sm:gap-4">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0 || Boolean(flyingDir)}
          className="flex flex-col items-center gap-1 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed group"
          title="Undo last swipe"
        >
          <span className="w-11 h-11 rounded-full bg-white border border-amber-200 text-amber-600 shadow-sm flex items-center justify-center group-hover:scale-105 group-active:scale-95 transition-transform">
            <RotateCcw className="w-4 h-4" />
          </span>
          <span className="text-[11px] font-semibold text-slate-500">Undo</span>
        </button>

        <button
          type="button"
          onClick={() => performSwipe('left')}
          disabled={Boolean(flyingDir)}
          className="flex flex-col items-center gap-1 cursor-pointer group"
          title={leftLabel === 'NOT R' ? 'Mark Not Required' : 'Skip profile'}
        >
          <span className="w-14 h-14 rounded-full bg-white border-2 border-rose-200 text-rose-600 shadow-md flex items-center justify-center group-hover:bg-rose-50 group-hover:scale-105 group-active:scale-95 transition-all">
            <X className="w-7 h-7 stroke-[2.5]" />
          </span>
          <span className="text-[11px] font-bold text-rose-600">
            {leftLabel === 'NOT R' ? 'Not R' : 'Skip'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenDrawer(currentRecord.id, 'biodata')}
          className="flex flex-col items-center gap-1 cursor-pointer group"
          title="Open Full Biodata"
        >
          <span className="w-11 h-11 rounded-full bg-white border border-indigo-200 text-indigo-600 shadow-sm flex items-center justify-center group-hover:bg-indigo-50 group-hover:scale-105 group-active:scale-95 transition-all">
            <Eye className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-semibold text-slate-600">Details</span>
        </button>

        <button
          type="button"
          onClick={() => performSwipe('right')}
          disabled={Boolean(flyingDir)}
          className="flex flex-col items-center gap-1 cursor-pointer group"
          title="Shortlist profile"
        >
          <span className="w-14 h-14 rounded-full bg-emerald-600 text-white shadow-md flex items-center justify-center group-hover:bg-emerald-700 group-hover:scale-105 group-active:scale-95 transition-all">
            <Check className="w-7 h-7 stroke-[2.5]" />
          </span>
          <span className="text-[11px] font-bold text-emerald-700">
            {isAdmin && settings.rightSwipeStatus !== 'Reviewed'
              ? settings.rightSwipeStatus.split(' ')[0]
              : 'Shortlist'}
          </span>
        </button>
      </div>

      {/* Subtle Role-Aware Footer Hint */}
      <p className="text-center text-[11px] text-slate-400">
        {isAdmin
          ? `Right → ${settings.rightSwipeStatus} • Left → ${
              settings.leftSwipeAction === 'not-required' ? 'Not Required (Not R)' : 'Skip'
            }`
          : 'Family Browse Mode — swiping will not modify saved statuses'}
      </p>
    </div>
  );
};

/* ============================================================================
 * HYBRID CARD (Concept 1 Photo Deck when photos exist, Concept 3 Dossier when no photos)
 * ========================================================================== */
const HybridProfileCard: React.FC<{
  record: BiodataRecord;
  photoIdx: number;
  isAdmin: boolean;
  onPhotoIdxChange: (idx: number) => void;
  onOpenDetails: () => void;
  onOpenFinder: () => void;
}> = ({ record, photoIdx, isAdmin, onPhotoIdxChange, onOpenDetails, onOpenFinder }) => {
  const photos = record.photos || [];
  const hasPhotos = photos.length > 0;
  const safePhotoIdx = hasPhotos ? Math.min(photoIdx, photos.length - 1) : 0;
  const currentPhoto = hasPhotos ? photos[safePhotoIdx] : null;
  const statusStyle = STATUS_STYLES[record.status] || STATUS_STYLES.New;
  const isNotRequired = record.status === 'Not Required';

  const familySummary = [
    record.father ? `Father: ${record.father}` : '',
    record.mother ? `Mother: ${record.mother}` : '',
    record.sibling ? `Siblings: ${record.sibling}` : '',
  ]
    .filter(Boolean)
    .join(' • ');

  if (hasPhotos && currentPhoto) {
    // CONCEPT 1 LAYOUT: Photo-First Balanced Matrimonial Card
    return (
      <div className="h-full bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden flex flex-col">
        {/* Top Photo Area (44%) */}
        <div className="relative h-[44%] bg-slate-900 shrink-0 overflow-hidden">
          <img
            src={`/api/photos/${encodeURIComponent(currentPhoto.id)}`}
            alt={record.name}
            draggable={false}
            className="w-full h-full object-cover object-top"
          />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/55 to-transparent pointer-events-none" />

          {/* Top-left badges */}
          <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
            <ForPersonBadge value={record.forPerson} />
            {isNotRequired && (
              <span className="px-2 py-0.5 rounded-full bg-slate-900/80 text-white text-[11px] font-bold">
                Not R
              </span>
            )}
          </div>

          {/* Photo pagination dots + prev/next buttons */}
          {photos.length > 1 && (
            <>
              <div className="absolute top-3 right-3 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/55 text-white text-[11px] font-semibold">
                <Camera className="w-3 h-3" />
                {safePhotoIdx + 1}/{photos.length}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPhotoIdxChange((safePhotoIdx - 1 + photos.length) % photos.length);
                }}
                aria-label="Previous photo"
                className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onPhotoIdxChange((safePhotoIdx + 1) % photos.length);
                }}
                aria-label="Next photo"
                className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-black/40 text-white flex items-center justify-center hover:bg-black/60 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </>
          )}

          {/* Current status bar accent */}
          <span
            aria-hidden="true"
            className={`absolute bottom-0 inset-x-0 h-1 ${statusStyle.bar}`}
          />
        </div>

        {/* Bottom Structured Highlights (56%) */}
        <div className="flex-1 p-4 flex flex-col justify-between overflow-hidden">
          <div className="space-y-2.5 overflow-y-auto pr-0.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-lg font-bold text-slate-900 leading-tight truncate">
                  {record.name}
                  {record.age !== null ? `, ${record.age}` : ''}
                </h3>
                <div className="flex items-center gap-1.5 flex-wrap mt-1 text-xs font-medium text-slate-600">
                  {record.height && (
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold">
                      {record.height}
                    </span>
                  )}
                  {record.salary && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                      {record.salary}
                    </span>
                  )}
                  <StatusPill value={record.status} />
                </div>
              </div>
              {isAdmin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenFinder();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 text-xs font-bold hover:bg-indigo-100 shrink-0 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" /> Find
                </button>
              )}
            </div>

            {record.workExperience && (
              <div className="flex items-start gap-2 text-xs text-slate-800">
                <Briefcase className="w-3.5 h-3.5 text-indigo-500 mt-0.5 shrink-0" />
                <span className="font-semibold line-clamp-2">{record.workExperience}</span>
              </div>
            )}

            {record.education && (
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <GraduationCap className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="line-clamp-2">{record.education}</span>
              </div>
            )}

            {(record.address || record.pob) && (
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <MapPin className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="line-clamp-1">{record.address || record.pob}</span>
              </div>
            )}

            {familySummary && (
              <div className="flex items-start gap-2 text-xs text-slate-600">
                <Users className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0" />
                <span className="line-clamp-2">{familySummary}</span>
              </div>
            )}

            {record.gotrasToAvoid && (
              <div className="rounded-xl bg-amber-50 border border-amber-200/80 px-3 py-1.5 text-xs text-amber-900 line-clamp-2">
                <span className="font-bold">Gotras: </span>
                {record.gotrasToAvoid}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenDetails}
            className="mt-2 pt-2.5 border-t border-slate-100 w-full inline-flex items-center justify-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer shrink-0"
          >
            Tap for Full Biodata &amp; Contact <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  // CONCEPT 3 LAYOUT: Info-First Structured Dossier Card (No photo required!)
  return (
    <div className="h-full bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden flex flex-col">
      {/* Status accent top bar */}
      <span aria-hidden="true" className={`h-1.5 w-full shrink-0 ${statusStyle.bar}`} />

      {/* Header Strip with Monogram Avatar */}
      <div className="px-4 py-3.5 bg-indigo-50/50 border-b border-slate-200/80 flex items-start gap-3 shrink-0">
        <div
          className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${getGradientForName(
            record.name
          )} text-white font-bold text-base flex items-center justify-center shadow-xs shrink-0`}
        >
          {getInitials(record.name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight truncate">
              {record.name}
            </h3>
            {isAdmin && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenFinder();
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-100/80 text-indigo-700 text-[11px] font-bold hover:bg-indigo-100 shrink-0 cursor-pointer"
              >
                <Search className="w-3 h-3" /> Find
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap mt-1 text-xs">
            {record.age !== null && (
              <span className="font-semibold text-slate-700">{record.age} yrs</span>
            )}
            {record.height && (
              <span className="text-slate-600">• {record.height}</span>
            )}
            {record.salary && (
              <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold">
                {record.salary}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 flex-wrap mt-2">
            <ForPersonBadge value={record.forPerson} />
            {isNotRequired ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-300 text-slate-600 text-[11px] font-bold">
                Not R
              </span>
            ) : (
              <StatusPill value={record.status} />
            )}
          </div>
        </div>
      </div>

      {/* Scrollable Structured Dossier Blocks */}
      <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
        {(record.workExperience || record.education) && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5" /> Career &amp; Education
            </div>
            {record.workExperience && (
              <div className="text-xs sm:text-sm font-semibold text-slate-900 leading-snug">
                {record.workExperience}
              </div>
            )}
            {record.education && (
              <div className="text-xs text-slate-600 leading-snug">{record.education}</div>
            )}
          </div>
        )}

        {(record.father || record.mother || record.sibling) && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5" /> Family
            </div>
            {record.father && (
              <div className="text-xs text-slate-800">
                <span className="font-semibold text-slate-500">Father: </span>
                {record.father}
              </div>
            )}
            {record.mother && (
              <div className="text-xs text-slate-800">
                <span className="font-semibold text-slate-500">Mother: </span>
                {record.mother}
              </div>
            )}
            {record.sibling && (
              <div className="text-xs text-slate-800">
                <span className="font-semibold text-slate-500">Siblings: </span>
                {record.sibling}
              </div>
            )}
          </div>
        )}

        {(record.gotrasToAvoid || record.address || record.pob) && (
          <div className="rounded-2xl bg-amber-50/70 border border-amber-200/80 p-3 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Gotras &amp; Location
            </div>
            {record.gotrasToAvoid && (
              <div className="text-xs font-semibold text-amber-950">
                {record.gotrasToAvoid}
              </div>
            )}
            {(record.address || record.pob) && (
              <div className="text-xs text-slate-700">
                {[record.address, record.pob && !record.address.includes(record.pob) ? `Birth: ${record.pob}` : '']
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            )}
          </div>
        )}

        {(record.moreInfo || record.preference) && (
          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5" /> Notes &amp; Details
            </div>
            {record.preference && (
              <div className="text-xs text-slate-700">
                <span className="font-semibold text-slate-500">Preference: </span>
                {record.preference}
              </div>
            )}
            {record.moreInfo && (
              <div className="text-xs text-slate-700 whitespace-pre-line line-clamp-4">
                {record.moreInfo}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Full Biodata Trigger */}
      <div className="px-4 py-2.5 border-t border-slate-100 bg-white shrink-0">
        <button
          type="button"
          onClick={onOpenDetails}
          className="w-full inline-flex items-center justify-center gap-1 text-xs font-bold text-indigo-600 hover:text-indigo-700 cursor-pointer"
        >
          Open Full Biodata, Contact &amp; Share <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
