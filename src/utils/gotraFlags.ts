import type { FamilyBiodata } from '../types';

export interface GotraRule {
  canonical: string;
  variants: string[];
}

export interface GotraTextSegment {
  text: string;
  flagged: boolean;
  canonical?: string;
}

// Built-in family gotras (Shweta & Suchita's gotras + Panwar) with common spelling variants
const BASE_GOTRA_RULES: GotraRule[] = [
  {
    canonical: 'Punia',
    variants: ['punia', 'poonia', 'puniya', 'pooniya'],
  },
  {
    canonical: 'Kaliramana',
    variants: [
      'kaliramana',
      'kaliramna',
      'kalaramna',
      'kalaramana',
      'kaliraman',
      'kalaraman',
      'kali ramana',
      'kali ramna',
      'kala ramna',
      'kala ramana',
    ],
  },
  {
    canonical: 'Lohan',
    variants: ['lohan', 'lohaan'],
  },
  {
    canonical: 'Panwar',
    variants: ['panwar', 'pawar', 'ponwar', 'panwaar'],
  },
];

const IGNORE_GOTRA_TOKENS = new Set([
  'gotra',
  'gotras',
  'self',
  'father',
  'mother',
  'dadi',
  'nani',
  'grandmother',
  'grand',
  'avoid',
  'and',
  'or',
  'not',
  'specified',
  'none',
  'nil',
]);

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildFlaggedGotraRules(familyProfiles?: FamilyBiodata[]): GotraRule[] {
  const rules: GotraRule[] = BASE_GOTRA_RULES.map((r) => ({
    canonical: r.canonical,
    variants: [...r.variants],
  }));

  const knownVariants = new Set<string>();
  for (const r of rules) {
    for (const v of r.variants) {
      knownVariants.add(v.toLowerCase());
    }
  }

  if (Array.isArray(familyProfiles)) {
    for (const profile of familyProfiles) {
      const rawGotras = String(profile?.gotras || '');
      if (!rawGotras.trim()) continue;
      // Split on common separators (|, comma, semicolon, slash, &, "and")
      const parts = rawGotras
        .split(/[|,;/&\n]+|\band\b/i)
        .map((s) => s.replace(/^[^:]+:\s*/, '').trim())
        .filter(Boolean);

      for (const part of parts) {
        const cleaned = part.replace(/[^a-zA-Z\s-]/g, '').replace(/\s+/g, ' ').trim();
        const lower = cleaned.toLowerCase();
        if (!lower || lower.length < 3 || IGNORE_GOTRA_TOKENS.has(lower)) continue;
        if (knownVariants.has(lower)) continue;
        knownVariants.add(lower);
        rules.push({
          canonical: cleaned,
          variants: [lower],
        });
      }
    }
  }

  return rules;
}

function buildMatcher(rules: GotraRule[]): {
  regex: RegExp;
  variantToCanonical: Map<string, string>;
} | null {
  const variantToCanonical = new Map<string, string>();
  const allVariants: string[] = [];

  for (const rule of rules) {
    for (const v of rule.variants) {
      const norm = v.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!norm) continue;
      if (!variantToCanonical.has(norm)) {
        variantToCanonical.set(norm, rule.canonical);
        allVariants.push(norm);
      }
    }
  }

  if (allVariants.length === 0) return null;

  // Match longer variants first (e.g. "kali ramana" before shorter tokens)
  allVariants.sort((a, b) => b.length - a.length);
  const pattern = allVariants
    .map((v) => escapeRegExp(v).replace(/\s+/g, '\\s+'))
    .join('|');

  return {
    regex: new RegExp(`\\b(?:${pattern})\\b`, 'gi'),
    variantToCanonical,
  };
}

export function findFlaggedGotras(
  text: string | undefined | null,
  familyProfiles?: FamilyBiodata[]
): string[] {
  if (!text || !text.trim()) return [];
  const rules = buildFlaggedGotraRules(familyProfiles);
  const matcher = buildMatcher(rules);
  if (!matcher) return [];

  const found: string[] = [];
  const seen = new Set<string>();
  let match: RegExpExecArray | null;
  while ((match = matcher.regex.exec(text)) !== null) {
    const norm = match[0].toLowerCase().replace(/\s+/g, ' ').trim();
    const canonical = matcher.variantToCanonical.get(norm) || match[0];
    if (!seen.has(canonical.toLowerCase())) {
      seen.add(canonical.toLowerCase());
      found.push(canonical);
    }
  }
  return found;
}

export function splitTextByFlaggedGotras(
  text: string,
  familyProfiles?: FamilyBiodata[]
): GotraTextSegment[] {
  if (!text) return [];
  const rules = buildFlaggedGotraRules(familyProfiles);
  const matcher = buildMatcher(rules);
  if (!matcher) return [{ text, flagged: false }];

  const segments: GotraTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = matcher.regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ text: text.slice(lastIndex, match.index), flagged: false });
    }
    const raw = match[0];
    const norm = raw.toLowerCase().replace(/\s+/g, ' ').trim();
    segments.push({
      text: raw,
      flagged: true,
      canonical: matcher.variantToCanonical.get(norm) || raw,
    });
    lastIndex = match.index + raw.length;
  }

  if (lastIndex < text.length) {
    segments.push({ text: text.slice(lastIndex), flagged: false });
  }

  return segments.length > 0 ? segments : [{ text, flagged: false }];
}
