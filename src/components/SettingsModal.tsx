import React, { useEffect } from 'react';
import {
  X,
  Settings,
  LayoutGrid,
  Layers,
  Sun,
  Moon,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import type { TrackingStatus } from '../types';

export type BrowseMode = 'cards' | 'swipe';
export type RightSwipeStatus = Exclude<TrackingStatus, 'New' | 'Not Required'>;
export type LeftSwipeAction = 'not-required' | 'skip';

export interface ViewSettings {
  browseMode: BrowseMode;
  hideNotRequiredInSwipe: boolean;
  rightSwipeStatus: RightSwipeStatus;
  leftSwipeAction: LeftSwipeAction;
}

export const DEFAULT_VIEW_SETTINGS: ViewSettings = {
  browseMode: 'cards',
  hideNotRequiredInSwipe: true,
  rightSwipeStatus: 'Reviewed',
  leftSwipeAction: 'not-required',
};

const STORAGE_KEY = 'bt_view_settings_v1';

export function loadViewSettings(): ViewSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_VIEW_SETTINGS;
    const parsed = JSON.parse(raw);
    return {
      browseMode: parsed.browseMode === 'swipe' ? 'swipe' : 'cards',
      hideNotRequiredInSwipe:
        typeof parsed.hideNotRequiredInSwipe === 'boolean'
          ? parsed.hideNotRequiredInSwipe
          : true,
      rightSwipeStatus: (
        ['Reviewed', 'Contacted (Our Side)', 'In Talks (Both Sides)', 'Agreed'] as const
      ).includes(parsed.rightSwipeStatus)
        ? parsed.rightSwipeStatus
        : 'Reviewed',
      leftSwipeAction: parsed.leftSwipeAction === 'skip' ? 'skip' : 'not-required',
    };
  } catch {
    return DEFAULT_VIEW_SETTINGS;
  }
}

export function saveViewSettings(settings: ViewSettings) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

interface SettingsModalProps {
  open: boolean;
  isAdmin: boolean;
  darkMode: boolean;
  settings: ViewSettings;
  onToggleTheme: () => void;
  onChange: (next: ViewSettings) => void;
  onClose: () => void;
}

const RIGHT_SWIPE_CHOICES: { value: RightSwipeStatus; label: string }[] = [
  { value: 'Reviewed', label: 'Reviewed (Shortlist)' },
  { value: 'Contacted (Our Side)', label: 'Contacted (Our Side)' },
  { value: 'In Talks (Both Sides)', label: 'In Talks (Both Sides)' },
  { value: 'Agreed', label: 'Agreed' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  isAdmin,
  darkMode,
  settings,
  onToggleTheme,
  onChange,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  if (!open) return null;

  const update = (patch: Partial<ViewSettings>) => {
    const next = { ...settings, ...patch };
    saveViewSettings(next);
    onChange(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-600 text-white flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 leading-tight">View Settings</h2>
              <p className="text-xs text-slate-500">Choose how you browse profiles</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
            aria-label="Close settings"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 max-h-[75dvh] overflow-y-auto">
          {/* Browse View Mode */}
          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
              Profile Browse Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => update({ browseMode: 'cards' })}
                className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                  settings.browseMode === 'cards'
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <LayoutGrid
                    className={`w-5 h-5 ${
                      settings.browseMode === 'cards' ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  {settings.browseMode === 'cards' && (
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
                <div className="text-sm font-bold text-slate-900 mt-2">Cards &amp; Table</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Classic grid list with quick scan
                </div>
              </button>

              <button
                type="button"
                onClick={() => update({ browseMode: 'swipe' })}
                className={`text-left p-3.5 rounded-2xl border-2 transition-all cursor-pointer ${
                  settings.browseMode === 'swipe'
                    ? 'border-indigo-600 bg-indigo-50/50 shadow-2xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Layers
                    className={`w-5 h-5 ${
                      settings.browseMode === 'swipe' ? 'text-indigo-600' : 'text-slate-400'
                    }`}
                  />
                  {settings.browseMode === 'swipe' && (
                    <CheckCircle2 className="w-4 h-4 text-indigo-600" />
                  )}
                </div>
                <div className="text-sm font-bold text-slate-900 mt-2">Swipe Deck</div>
                <div className="text-xs text-slate-500 mt-0.5">
                  One-by-one swipe left &amp; right
                </div>
              </button>
            </div>
          </div>

          {/* Swipe Mode Preferences */}
          <div className="space-y-3 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Swipe Deck Options
              </span>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                  <ShieldCheck className="w-3 h-3" /> Admin Active
                </span>
              )}
            </div>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200/80 cursor-pointer">
              <div>
                <div className="text-sm font-semibold text-slate-800">
                  Hide &quot;Not R&quot; profiles in deck
                </div>
                <div className="text-xs text-slate-500">
                  Skip already rejected profiles while swiping (unless filtered)
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.hideNotRequiredInSwipe}
                onChange={(e) => update({ hideNotRequiredInSwipe: e.target.checked })}
                className="w-4 h-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 shrink-0"
              />
            </label>

            {isAdmin ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Right Swipe (✓) marks as:
                  </span>
                  <select
                    value={settings.rightSwipeStatus}
                    onChange={(e) =>
                      update({ rightSwipeStatus: e.target.value as RightSwipeStatus })
                    }
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-400"
                  >
                    {RIGHT_SWIPE_CHOICES.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Left Swipe (✕) action:
                  </span>
                  <select
                    value={settings.leftSwipeAction}
                    onChange={(e) =>
                      update({ leftSwipeAction: e.target.value as LeftSwipeAction })
                    }
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:border-indigo-400"
                  >
                    <option value="not-required">Mark &quot;Not Required&quot; (Not R)</option>
                    <option value="skip">Just Skip (keep status)</option>
                  </select>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200/80 rounded-xl px-3 py-2.5">
                In Family View, swiping left or right lets you browse and shortlist locally without changing saved tracking statuses.
              </p>
            )}
          </div>

          {/* Appearance */}
          <div className="pt-4 border-t border-slate-100 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold text-slate-800">Appearance</div>
              <div className="text-xs text-slate-500">
                {darkMode ? 'Dark Mode enabled' : 'Light Mode enabled'}
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {darkMode ? (
                <>
                  <Sun className="w-4 h-4 text-amber-400" /> Light Mode
                </>
              ) : (
                <>
                  <Moon className="w-4 h-4 text-indigo-600" /> Dark Mode
                </>
              )}
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
