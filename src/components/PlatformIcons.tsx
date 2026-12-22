import React from 'react';
import { ChevronDown } from 'lucide-react';
import type { ForPerson, PlatformKey, TrackingStatus } from '../types';

export const STATUS_OPTIONS: TrackingStatus[] = [
  'New',
  'Reviewed',
  'Contacted (Our Side)',
  'In Talks (Both Sides)',
  'Agreed',
  'Not Required',
];
export const FOR_PERSON_OPTIONS: ForPerson[] = ['Both', 'Shweta', 'Suchita'];

export const STATUS_SHORT_LABELS: Record<TrackingStatus, string> = {
  New: 'New',
  Reviewed: 'Reviewed',
  'Contacted (Our Side)': 'Contacted',
  'In Talks (Both Sides)': 'In Talks',
  Agreed: 'Agreed',
  'Not Required': 'Not Required',
};

export const FOR_PERSON_STYLES: Record<ForPerson, string> = {
  Shweta: 'bg-rose-50 text-rose-800 border-rose-200',
  Suchita: 'bg-sky-50 text-sky-800 border-sky-200',
  Both: 'bg-violet-50 text-violet-800 border-violet-200',
};

export const STATUS_STYLES: Record<
  TrackingStatus,
  {
    badge: string;
    dot: string;
    bar: string;
    select: string;
    ring: string;
    pillActive: string;
  }
> = {
  New: {
    badge: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-500',
    bar: 'bg-sky-500',
    select: 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100/80',
    ring: 'focus:ring-sky-400',
    pillActive: 'bg-sky-600 text-white border-sky-600',
  },
  Reviewed: {
    badge: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    dot: 'bg-indigo-500',
    bar: 'bg-indigo-500',
    select: 'bg-indigo-50 text-indigo-800 border-indigo-200 hover:bg-indigo-100/80',
    ring: 'focus:ring-indigo-400',
    pillActive: 'bg-indigo-600 text-white border-indigo-600',
  },
  'Contacted (Our Side)': {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-500',
    bar: 'bg-amber-500',
    select: 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100/80',
    ring: 'focus:ring-amber-400',
    pillActive: 'bg-amber-500 text-white border-amber-500',
  },
  'In Talks (Both Sides)': {
    badge: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-500',
    bar: 'bg-teal-500',
    select: 'bg-teal-50 text-teal-800 border-teal-200 hover:bg-teal-100/80',
    ring: 'focus:ring-teal-400',
    pillActive: 'bg-teal-600 text-white border-teal-600',
  },
  Agreed: {
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-500',
    bar: 'bg-emerald-500',
    select: 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100/80',
    ring: 'focus:ring-emerald-400',
    pillActive: 'bg-emerald-600 text-white border-emerald-600',
  },
  'Not Required': {
    badge: 'bg-slate-100 text-slate-600 border-slate-200',
    dot: 'bg-slate-400',
    bar: 'bg-slate-400',
    select: 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200/70',
    ring: 'focus:ring-slate-400',
    pillActive: 'bg-slate-600 text-white border-slate-600',
  },
};

export const PLATFORM_META: Record<
  PlatformKey,
  {
    label: string;
    shortLabel: string;
    activeClass: string;
    inactiveClass: string;
    placeholder: string;
  }
> = {
  linkedin: {
    label: 'LinkedIn',
    shortLabel: 'LI',
    activeClass: 'bg-[#0A66C2] text-white border-[#0A66C2] hover:bg-[#004182]',
    inactiveClass: 'bg-slate-50 text-slate-400 border-slate-200 hover:border-[#0A66C2]/50 hover:text-[#0A66C2]',
    placeholder: 'https://www.linkedin.com/in/...',
  },
  facebook: {
    label: 'Facebook',
    shortLabel: 'FB',
    activeClass: 'bg-[#1877F2] text-white border-[#1877F2] hover:bg-[#0c5dc7]',
    inactiveClass: 'bg-slate-50 text-slate-400 border-slate-200 hover:border-[#1877F2]/50 hover:text-[#1877F2]',
    placeholder: 'https://www.facebook.com/...',
  },
  instagram: {
    label: 'Instagram',
    shortLabel: 'IG',
    activeClass: 'bg-gradient-to-tr from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white border-transparent hover:opacity-90',
    inactiveClass: 'bg-slate-50 text-slate-400 border-slate-200 hover:border-pink-400/60 hover:text-pink-600',
    placeholder: 'https://www.instagram.com/...',
  },
  google: {
    label: 'Google / Web',
    shortLabel: 'G',
    activeClass: 'bg-indigo-600 text-white border-indigo-600 hover:bg-indigo-700',
    inactiveClass: 'bg-slate-50 text-slate-400 border-slate-200 hover:border-indigo-400 hover:text-indigo-600',
    placeholder: 'https://... (hospital page, news, portfolio, etc.)',
  },
};

export const PlatformIcon: React.FC<{ platform: PlatformKey; className?: string }> = ({
  platform,
  className = 'w-3.5 h-3.5',
}) => {
  switch (platform) {
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.88 8.56a1.68 1.68 0 0 0 1.68-1.68c0-.93-.75-1.69-1.68-1.69a1.69 1.69 0 0 0-1.69 1.69c0 .93.76 1.68 1.69 1.68m1.39 9.94v-8.37H5.5v8.37h2.77z" />
        </svg>
      );
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95c5.05-.5 9-4.76 9-9.95z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M7.8 2h8.4C19.4 2 22 4.6 22 7.8v8.4a5.8 5.8 0 0 1-5.8 5.8H7.8C4.6 22 2 19.4 2 16.2V7.8A5.8 5.8 0 0 1 7.8 2m-.2 2A3.6 3.6 0 0 0 4 7.6v8.8C4 18.39 5.61 20 7.6 20h8.8a3.6 3.6 0 0 0 3.6-3.6V7.6C20 5.61 18.39 4 16.4 4H7.6m9.65 1.5a1.25 1.25 0 0 1 1.25 1.25A1.25 1.25 0 0 1 17.25 8 1.25 1.25 0 0 1 16 6.75a1.25 1.25 0 0 1 1.25-1.25M12 7a5 5 0 0 1 5 5 5 5 0 0 1-5 5 5 5 0 0 1-5-5 5 5 0 0 1 5-5m0 2a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3z" />
        </svg>
      );
    case 'google':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z" />
        </svg>
      );
  }
};

export const StatusPill: React.FC<{ value: TrackingStatus }> = ({ value }) => {
  const style = STATUS_STYLES[value] || STATUS_STYLES.New;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold ${style.badge}`}
    >
      <span className={`w-2 h-2 rounded-full ${style.dot}`} />
      {value}
    </span>
  );
};

export const StatusColorDot: React.FC<{ value: TrackingStatus; size?: 'sm' | 'md' }> = ({
  value,
  size = 'md',
}) => {
  const style = STATUS_STYLES[value] || STATUS_STYLES.New;
  return (
    <span
      title={value}
      aria-label={value}
      className={`inline-block rounded-full shrink-0 ring-4 ring-white/80 ${style.dot} ${
        size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3'
      }`}
    />
  );
};

export const ForPersonBadge: React.FC<{ value?: ForPerson }> = ({ value = 'Both' }) => {
  const style = FOR_PERSON_STYLES[value] || FOR_PERSON_STYLES.Both;
  const label = value === 'Both' ? 'Shweta & Suchita' : `For ${value}`;
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-medium ${style}`}>
      {label}
    </span>
  );
};

export const ForPersonSelect: React.FC<{
  value: ForPerson;
  onChange: (next: ForPerson) => void;
}> = ({ value, onChange }) => {
  const style = FOR_PERSON_STYLES[value] || FOR_PERSON_STYLES.Both;
  return (
    <div className="relative inline-flex items-center max-w-full">
      <select
        value={value}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.value as ForPerson)}
        aria-label="Profile intended for"
        className={`appearance-none cursor-pointer rounded-full border font-medium pl-3 pr-7 py-1 text-base sm:text-xs leading-snug focus:outline-none focus:ring-2 focus:ring-indigo-400 max-w-full ${style}`}
      >
        <option value="Both" className="bg-white text-slate-900">For Both</option>
        <option value="Shweta" className="bg-white text-slate-900">For Shweta</option>
        <option value="Suchita" className="bg-white text-slate-900">For Suchita</option>
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 w-3.5 h-3.5 opacity-70" />
    </div>
  );
};

export const StatusSelect: React.FC<{
  value: TrackingStatus;
  onChange: (next: TrackingStatus) => void;
  disabled?: boolean;
  compact?: boolean;
}> = ({ value, onChange, disabled, compact }) => {
  const style = STATUS_STYLES[value] || STATUS_STYLES.New;

  return (
    <div className="relative inline-flex items-center max-w-full">
      <span
        className={`pointer-events-none absolute left-2.5 w-2 h-2 rounded-full ${style.dot}`}
      />
      <select
        value={value}
        disabled={disabled}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => onChange(e.target.value as TrackingStatus)}
        aria-label="Tracking status"
        className={`appearance-none cursor-pointer rounded-full border font-medium leading-snug transition-colors focus:outline-none focus:ring-2 max-w-full ${
          style.select
        } ${style.ring} ${
          compact ? 'pl-6 pr-7 py-1 text-base sm:text-xs' : 'pl-6.5 pr-8 py-1.5 text-base sm:text-xs'
        }`}
      >
        {STATUS_OPTIONS.map((opt) => (
          <option key={opt} value={opt} className="bg-white text-slate-900">
            {opt}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2 w-3.5 h-3.5 opacity-70" />
    </div>
  );
};
