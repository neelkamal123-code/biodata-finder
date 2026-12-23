import crypto from 'node:crypto';
import type { Config, Context } from '@netlify/functions';
import { getStore } from '@netlify/blobs';
import {
  buildSmartQueries,
  calculateAge,
  parseBiodataText,
  splitBulkBiodatas,
} from '../../server/parser.js';
import {
  generateCandidateSummaryWithGemini,
  isGeminiConfigured,
  parseBiodatasWithGemini,
  parseExternalSummaryFallback,
  parseExternalSummaryWithGemini,
} from '../../server/aiParser.js';
import { searchProfilesForBiodata } from '../../server/searchService.js';

const VALID_STATUSES = [
  'New',
  'Reviewed',
  'Contacted (Our Side)',
  'In Talks (Both Sides)',
  'Agreed',
  'Not Required',
] as const;
const VALID_FOR_PERSON = ['Both', 'Shweta', 'Suchita'] as const;

function normalizeStatus(status: unknown): (typeof VALID_STATUSES)[number] {
  const s = String(status || '').trim();
  if ((VALID_STATUSES as readonly string[]).includes(s)) {
    return s as (typeof VALID_STATUSES)[number];
  }
  if (s === 'Pending') return 'New';
  return 'New';
}

const COOKIE_NAME = 'bt_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

const GROOM_SHEET_HEADERS = [
  'Name',
  'For',
  'Status',
  'Age',
  'DOB',
  'Height',
  'Education',
  'Work Experience',
  'Salary',
  'Address',
  'Mobile',
  'Father',
  'Mother',
  'Siblings',
  'Gotras to Avoid',
  'Preference',
  'LinkedIn',
  'Facebook',
  'Instagram',
  'Google / Web',
  'Notes',
  'More Info',
  'Updated At',
  'Record ID',
];

const FAMILY_SHEET_HEADERS = [
  'Profile',
  'Name',
  'Age',
  'DOB',
  'POB',
  'Height',
  'Marital Status',
  'Education',
  'Qualifications',
  'Career / Job',
  'Father',
  'Mother',
  'Siblings',
  'Gotras',
  'Hobbies',
  'Preferences',
  'Address',
  'Native Place',
  'Contact',
  'More Info',
  'Updated At',
];

const DEFAULT_SYNC_CONFIG = {
  account: 'ontheground007@gmail.com',
  folderId: '1vSpaCwfpwqTm4dS9ZVwPUwfpb63tsr5K',
  folderName: 'shweta suchita biodata',
  folderUrl: 'https://drive.google.com/drive/folders/1vSpaCwfpwqTm4dS9ZVwPUwfpb63tsr5K',
  spreadsheetId: '1y8JMbJtPIDYeAuVoOTzirv5288uj924yF6qfXselN6E',
  spreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/1y8JMbJtPIDYeAuVoOTzirv5288uj924yF6qfXselN6E/edit',
  autoSync: true,
  appsScriptWebhookUrl: '',
  lastSyncedAt: null as string | null,
  lastSyncStatus: null as 'ok' | 'error' | null,
  lastSyncError: null as string | null,
};

function envGet(key: string, fallback = ''): string {
  try {
    const val = Netlify.env.get(key);
    if (val !== undefined && val !== '') return val;
  } catch {
    // fallback for non-Netlify runtime
  }
  return process.env[key] || fallback;
}

function getSessionSecret(): string {
  return envGet('SESSION_SECRET', 'punia-biodata-default-secret-change-in-env');
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(role: 'admin' | 'viewer'): string {
  const payload = Buffer.from(
    JSON.stringify({ role, exp: Date.now() + SESSION_MAX_AGE * 1000 }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string | undefined): 'admin' | 'viewer' | 'none' {
  if (!token) return 'none';
  const parts = token.split('.');
  if (parts.length !== 2) return 'none';
  const [payload, sig] = parts;
  const expected = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  if (!safeEqual(sig, expected)) return 'none';
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return 'none';
    if (parsed.role === 'admin' || parsed.role === 'viewer') return parsed.role;
    return 'none';
  } catch {
    return 'none';
  }
}

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

function getRole(req: Request): 'admin' | 'viewer' | 'none' {
  const cookies = parseCookies(req.headers.get('cookie'));
  return verifyToken(cookies[COOKIE_NAME]);
}

function buildCookieHeader(req: Request, role: 'admin' | 'viewer' | 'none'): string {
  const isHttps = req.url.startsWith('https://');
  const secure = isHttps ? '; Secure' : '';
  if (role === 'none') {
    return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
  }
  const token = signToken(role);
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}${secure}`;
}

function json(data: unknown, status = 200, extraHeaders?: Record<string, string>): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...(extraHeaders || {}),
    },
  });
}

function dataStore() {
  return getStore({ name: 'biodata-tracker', consistency: 'strong' });
}

function photoStore() {
  return getStore({ name: 'biodata-photos', consistency: 'strong' });
}

function docStore() {
  return getStore({ name: 'biodata-docs', consistency: 'strong' });
}

const INLINE_SAFE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
]);

function sanitizeDownloadFilename(name: string): string {
  return (
    String(name || 'document')
      .replace(/["\\\r\n/]/g, '_')
      .trim()
      .slice(0, 120) || 'document'
  );
}

async function readGrooms(): Promise<any[]> {
  const raw = await dataStore().get('grooms', { type: 'json' });
  if (!Array.isArray(raw)) return [];
  return raw.map((r) => ({
    ...r,
    gender: (r.gender || '').trim() || 'Male',
    status: normalizeStatus(r.status),
    forPerson: VALID_FOR_PERSON.includes(r.forPerson) ? r.forPerson : 'Both',
    photos: Array.isArray(r.photos) ? r.photos : [],
    aiSummary: r.aiSummary || null,
    aiSummaryVisibleToFamily: Boolean(r.aiSummaryVisibleToFamily),
    externalSummary: r.externalSummary || null,
    externalSummaryVisibleToFamily:
      typeof r.externalSummaryVisibleToFamily === 'boolean'
        ? r.externalSummaryVisibleToFamily
        : Boolean(r.externalSummary || (Array.isArray(r.externalDocs) && r.externalDocs.length > 0)),
    externalDocs: Array.isArray(r.externalDocs) ? r.externalDocs : [],
  }));
}

async function writeGrooms(records: any[]) {
  await dataStore().setJSON('grooms', records);
}

async function readFamily(): Promise<any[]> {
  const raw = await dataStore().get('family', { type: 'json' });
  if (!Array.isArray(raw)) return [];
  return raw.map((p) => ({
    ...p,
    age: calculateAge(p.dob),
    photos: Array.isArray(p.photos) ? p.photos : [],
  }));
}

async function writeFamily(profiles: any[]) {
  await dataStore().setJSON('family', profiles);
}

async function readSyncConfig() {
  const stored = (await dataStore().get('sync-config', { type: 'json' })) as any;
  const envWebhook = envGet('GOOGLE_SYNC_WEBHOOK_URL', '');
  const merged = {
    ...DEFAULT_SYNC_CONFIG,
    ...(stored || {}),
  };
  if (!merged.appsScriptWebhookUrl && envWebhook) {
    merged.appsScriptWebhookUrl = envWebhook;
  }
  return merged;
}

async function writeSyncConfig(patch: Record<string, any>) {
  const current = await readSyncConfig();
  const next = { ...current, ...patch };
  if (next.spreadsheetId) {
    next.spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${next.spreadsheetId}/edit`;
  }
  await dataStore().setJSON('sync-config', next);
  return next;
}

function buildRecord(input: any, timestamp = new Date().toISOString()) {
  const status = normalizeStatus(input.status);
  const forPerson = VALID_FOR_PERSON.includes(input.forPerson) ? input.forPerson : 'Both';
  const dob = input.dob || '';
  return {
    id: input.id || crypto.randomUUID(),
    name: input.name || 'Unnamed Profile',
    gender: (input.gender || '').trim() || 'Male',
    dob,
    age: input.age ?? calculateAge(dob),
    pob: input.pob || '',
    tob: input.tob || '',
    height: input.height || '',
    maritalStatus: input.maritalStatus || '',
    education: input.education || '',
    workExperience: input.workExperience || '',
    salary: input.salary || '',
    father: input.father || '',
    mother: input.mother || '',
    sibling: input.sibling || '',
    preference: input.preference || '',
    gotrasToAvoid: input.gotrasToAvoid || '',
    address: input.address || '',
    mobile: input.mobile || '',
    moreInfo: input.moreInfo || '',
    forPerson,
    status,
    notes: input.notes || '',
    aiSummary: input.aiSummary || null,
    aiSummaryVisibleToFamily: Boolean(input.aiSummaryVisibleToFamily),
    externalSummary: input.externalSummary || null,
    externalSummaryVisibleToFamily:
      typeof input.externalSummaryVisibleToFamily === 'boolean'
        ? input.externalSummaryVisibleToFamily
        : Boolean(input.externalSummary || (Array.isArray(input.externalDocs) && input.externalDocs.length > 0)),
    externalDocs: Array.isArray(input.externalDocs) ? input.externalDocs : [],
    profiles: {
      linkedin: input.profiles?.linkedin || '',
      facebook: input.profiles?.facebook || '',
      instagram: input.profiles?.instagram || '',
      google: input.profiles?.google || '',
    },
    photos: Array.isArray(input.photos) ? input.photos : [],
    discoveredCandidates: input.discoveredCandidates || {
      linkedin: [],
      facebook: [],
      instagram: [],
      google: [],
    },
    lastSearchedAt: input.lastSearchedAt || null,
    rawText: input.rawText || '',
    createdAt: input.createdAt || timestamp,
    updatedAt: timestamp,
    statusHistory: input.statusHistory || [
      { status, at: timestamp, note: 'Added to tracker' },
    ],
  };
}

function getSummary(records: any[]) {
  const stats = {
    total: records.length,
    newCount: 0,
    reviewed: 0,
    contacted: 0,
    inTalks: 0,
    agreed: 0,
    notRequired: 0,
    missingProfiles: 0,
  };
  for (const r of records) {
    const st = normalizeStatus(r.status);
    if (st === 'New') stats.newCount++;
    else if (st === 'Reviewed') stats.reviewed++;
    else if (st === 'Contacted (Our Side)') stats.contacted++;
    else if (st === 'In Talks (Both Sides)') stats.inTalks++;
    else if (st === 'Agreed') stats.agreed++;
    else if (st === 'Not Required') stats.notRequired++;
    const p = r.profiles || {};
    if (!p.linkedin && !p.facebook && !p.instagram && !p.google) {
      stats.missingProfiles++;
    }
  }
  return stats;
}

function buildGroomRows(records: any[]) {
  return [
    GROOM_SHEET_HEADERS,
    ...records.map((r) => [
      r.name || '',
      r.forPerson || 'Both',
      normalizeStatus(r.status),
      r.age ?? '',
      r.dob || '',
      r.height || '',
      r.education || '',
      r.workExperience || '',
      r.salary || '',
      r.address || '',
      r.mobile || '',
      r.father || '',
      r.mother || '',
      r.sibling || '',
      r.gotrasToAvoid || '',
      r.preference || '',
      r.profiles?.linkedin || '',
      r.profiles?.facebook || '',
      r.profiles?.instagram || '',
      r.profiles?.google || '',
      r.notes || '',
      (r.moreInfo || '').replace(/\n/g, ' | '),
      r.updatedAt ? new Date(r.updatedAt).toLocaleString('en-IN') : '',
      r.id || '',
    ]),
  ];
}

function buildFamilyRows(profiles: any[]) {
  return [
    FAMILY_SHEET_HEADERS,
    ...profiles.map((p) => [
      p.title || p.name,
      p.name || '',
      p.age ?? '',
      p.dob || '',
      p.pob || '',
      p.height || '',
      p.maritalStatus || '',
      (p.educationItems || []).map((e: any) => `${e.label}: ${e.value}`).join('\n'),
      p.qualifications || '',
      (p.careerItems || []).map((c: any) => `${c.label}: ${c.value}`).join('\n'),
      p.father || '',
      p.mother || '',
      (p.siblingItems || []).map((s: any) => `${s.label}: ${s.value}`).join('\n'),
      p.gotras || '',
      p.hobbies || '',
      p.preferences || '',
      p.address || '',
      p.nativePlace || '',
      p.contact || '',
      p.moreInfo || '',
      p.updatedAt ? new Date(p.updatedAt).toLocaleString('en-IN') : '',
    ]),
  ];
}

function getAppsScriptTemplate() {
  return `// Paste into Extensions -> Apps Script in your "Biodata Finder & Tracker" Google Sheet
// Click Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone
// Copy the Web App URL and paste it into Admin -> Drive Sync Settings on your Netlify site!

function doPost(e) {
  var body = JSON.parse(e.postData.contents);
  var ss = SpreadsheetApp.getActiveSpreadsheet();

  function writeTab(name, rows) {
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    sheet.clearContents();
    if (rows && rows.length > 0) {
      sheet.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
    }
  }

  if (body.grooms) writeTab('Grooms Tracker', body.grooms);
  if (body.family) writeTab('Shweta & Suchita', body.family);

  return ContentService.createTextOutput(JSON.stringify({ ok: true }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('Grooms Tracker');
  var rows = sheet ? sheet.getDataRange().getDisplayValues() : [];
  return ContentService.createTextOutput(JSON.stringify({ ok: true, rows: rows }))
    .setMimeType(ContentService.MimeType.JSON);
}`;
}

async function pushToWebhook() {
  const config = await readSyncConfig();
  const webhookUrl = (config.appsScriptWebhookUrl || '').trim();
  if (!webhookUrl) {
    throw new Error(
      'Google Sheet Webhook URL is not set yet. Open Drive Sync -> paste your Apps Script Web App URL to enable live Sheet sync from Netlify.'
    );
  }
  const grooms = await readGrooms();
  const family = await readFamily();
  const res = await fetch(webhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'sync',
      grooms: buildGroomRows(grooms),
      family: buildFamilyRows(family),
    }),
  });
  if (!res.ok) {
    const errMsg = `Google Sheet webhook returned HTTP ${res.status}`;
    await writeSyncConfig({ lastSyncStatus: 'error', lastSyncError: errMsg });
    throw new Error(errMsg);
  }
  const updatedConfig = await writeSyncConfig({
    lastSyncedAt: new Date().toISOString(),
    lastSyncStatus: 'ok',
    lastSyncError: null,
  });
  return {
    ok: true,
    groomsSynced: grooms.length,
    familySynced: family.length,
    config: updatedConfig,
  };
}

async function pullFromWebhook() {
  const config = await readSyncConfig();
  const webhookUrl = (config.appsScriptWebhookUrl || '').trim();
  if (!webhookUrl) {
    throw new Error('Google Sheet Webhook URL is not set yet.');
  }
  const res = await fetch(webhookUrl, { method: 'GET' });
  if (!res.ok) throw new Error(`Webhook returned HTTP ${res.status}`);
  const data = (await res.json()) as any;
  const rows: any[][] = data.rows || [];
  const records = await readGrooms();
  if (rows.length < 2) {
    return { ok: true, updatedCount: 0, records, summary: getSummary(records), config };
  }

  const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const colIdx = (name: string) => headers.indexOf(name.toLowerCase());
  const idxId = colIdx('Record ID');
  const idxName = colIdx('Name');
  const idxFor = colIdx('For');
  const idxStatus = colIdx('Status');
  const idxLinkedIn = colIdx('LinkedIn');
  const idxFacebook = colIdx('Facebook');
  const idxInstagram = colIdx('Instagram');
  const idxGoogle = colIdx('Google / Web');
  const idxNotes = colIdx('Notes');

  let updatedCount = 0;
  const now = new Date().toISOString();

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const rowId = idxId >= 0 ? String(row[idxId] || '').trim() : '';
    const rowName = idxName >= 0 ? String(row[idxName] || '').trim() : '';
    if (!rowId && !rowName) continue;

    const match = records.find(
      (r) =>
        (rowId && r.id === rowId) ||
        (rowName && r.name.toLowerCase() === rowName.toLowerCase())
    );
    if (!match) continue;

    let changed = false;
    if (idxStatus >= 0) {
      const st = String(row[idxStatus] || '').trim();
      if ((VALID_STATUSES as readonly string[]).includes(st) && st !== match.status) {
        const prev = match.status;
        match.status = st;
        match.statusHistory = [
          { status: st, at: now, note: `Updated from Google Sheet (${prev} → ${st})` },
          ...(match.statusHistory || []),
        ];
        changed = true;
      }
    }
    if (idxFor >= 0) {
      const fp = String(row[idxFor] || '').trim();
      if ((VALID_FOR_PERSON as readonly string[]).includes(fp) && fp !== match.forPerson) {
        match.forPerson = fp;
        changed = true;
      }
    }
    if (idxNotes >= 0) {
      const sheetNotes = String(row[idxNotes] || '').trim();
      if (sheetNotes !== (match.notes || '').trim()) {
        match.notes = sheetNotes;
        changed = true;
      }
    }
    const socials: [string, number][] = [
      ['linkedin', idxLinkedIn],
      ['facebook', idxFacebook],
      ['instagram', idxInstagram],
      ['google', idxGoogle],
    ];
    for (const [key, idx] of socials) {
      if (idx >= 0) {
        const val = String(row[idx] || '').trim();
        if (val !== (match.profiles?.[key] || '').trim()) {
          match.profiles = { ...(match.profiles || {}), [key]: val };
          changed = true;
        }
      }
    }
    if (changed) {
      match.updatedAt = now;
      updatedCount++;
    }
  }

  if (updatedCount > 0) {
    await writeGrooms(records);
  }

  const nextCfg = await writeSyncConfig({
    lastSyncedAt: now,
    lastSyncStatus: 'ok',
    lastSyncError: null,
  });

  return { ok: true, updatedCount, records, summary: getSummary(records), config: nextCfg };
}

function scheduleAutoSync(context: Context) {
  context.waitUntil(
    (async () => {
      try {
        const cfg = await readSyncConfig();
        if (cfg.autoSync && cfg.appsScriptWebhookUrl?.trim()) {
          await pushToWebhook();
        }
      } catch (err) {
        console.warn('[Auto-sync skipped/failed]', err);
      }
    })()
  );
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

function sanitizeForViewer(records: any[]) {
  return records.map((r) => ({
    ...r,
    aiSummary: r.aiSummaryVisibleToFamily ? r.aiSummary || null : null,
    aiSummaryVisibleToFamily: Boolean(r.aiSummaryVisibleToFamily),
    externalSummary: r.externalSummaryVisibleToFamily ? r.externalSummary || null : null,
    externalSummaryVisibleToFamily: Boolean(r.externalSummaryVisibleToFamily),
    externalDocs: r.externalSummaryVisibleToFamily ? r.externalDocs || [] : [],
    discoveredCandidates: { linkedin: [], facebook: [], instagram: [], google: [] },
  }));
}

export default async function handler(req: Request, context: Context): Promise<Response> {
  const url = new URL(req.url);
  const pathname = url.pathname.replace(/\/+$/, '');
  const method = req.method.toUpperCase();

  // Public health check
  if (method === 'GET' && pathname === '/api/health') {
    return json({ ok: true, runtime: 'netlify-functions', storage: 'netlify-blobs' });
  }

  // Auth endpoints
  if (method === 'GET' && pathname === '/api/auth/me') {
    const role = getRole(req);
    return json({ role });
  }

  if (method === 'POST' && pathname === '/api/auth/login') {
    const body = (await req.json().catch(() => ({}))) as any;
    const code = String(body.code || '').trim();
    const adminPassword = envGet('ADMIN_PASSWORD', 'kalilinux');
    const familyPin = envGet('FAMILY_PIN', '4207');

    if (code && safeEqual(code, adminPassword)) {
      return json(
        { ok: true, role: 'admin' },
        200,
        { 'Set-Cookie': buildCookieHeader(req, 'admin') }
      );
    }
    if (code && safeEqual(code, familyPin)) {
      return json(
        { ok: true, role: 'viewer' },
        200,
        { 'Set-Cookie': buildCookieHeader(req, 'viewer') }
      );
    }
    return json({ error: 'Incorrect PIN or password. Please try again.' }, 401);
  }

  if (method === 'POST' && pathname === '/api/auth/downgrade') {
    const role = getRole(req);
    if (role === 'none') return json({ error: 'Unauthorized' }, 401);
    return json(
      { ok: true, role: 'viewer' },
      200,
      { 'Set-Cookie': buildCookieHeader(req, 'viewer') }
    );
  }

  if (method === 'POST' && pathname === '/api/auth/logout') {
    return json(
      { ok: true, role: 'none' },
      200,
      { 'Set-Cookie': buildCookieHeader(req, 'none') }
    );
  }

  // Require at least viewer session for ALL other endpoints
  const role = getRole(req);
  if (role === 'none') {
    return json({ error: 'Please enter the family PIN to view this page.' }, 401);
  }

  // === VIEWER + ADMIN READ ENDPOINTS ===

  if (method === 'GET' && pathname === '/api/biodatas') {
    const records = await readGrooms();
    const out = role === 'admin' ? records : sanitizeForViewer(records);
    return json({ records: out, summary: getSummary(records), statuses: VALID_STATUSES, role });
  }

  if (method === 'GET' && pathname === '/api/family-biodatas') {
    const profiles = await readFamily();
    return json({ profiles });
  }

  const photoGetMatch = pathname.match(/^\/api\/photos\/([^/]+)$/);
  if (method === 'GET' && photoGetMatch) {
    const photoId = decodeURIComponent(photoGetMatch[1]);
    const entry = await photoStore().getWithMetadata(photoId, { type: 'arrayBuffer' });
    if (!entry) return new Response('Photo not found', { status: 404 });
    const contentType = (entry.metadata as any)?.contentType || 'image/jpeg';
    return new Response(entry.data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400',
      },
    });
  }

  const docGetMatch = pathname.match(/^\/api\/docs\/([^/]+)$/);
  if (method === 'GET' && docGetMatch) {
    const docId = decodeURIComponent(docGetMatch[1]);
    if (role !== 'admin') {
      const records = await readGrooms();
      const owner = records.find((r) =>
        (r.externalDocs || []).some((d: any) => d.id === docId)
      );
      if (!owner || !owner.externalSummaryVisibleToFamily) {
        return new Response('Document is not shared with family viewers', { status: 403 });
      }
    }
    const entry = await docStore().getWithMetadata(docId, { type: 'arrayBuffer' });
    if (!entry) return new Response('Document not found', { status: 404 });
    const meta = (entry.metadata || {}) as any;
    const contentType = String(meta.contentType || 'application/octet-stream');
    const safeName = sanitizeDownloadFilename(meta.name || 'document');
    const forceDownload = url.searchParams.get('download') === '1';
    const disposition =
      !forceDownload && INLINE_SAFE_MIME_TYPES.has(contentType.toLowerCase())
        ? 'inline'
        : 'attachment';

    return new Response(entry.data, {
      status: 200,
      headers: {
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': `${disposition}; filename="${safeName}"`,
        'Cache-Control': 'private, max-age=86400',
      },
    });
  }

  // === ADMIN-ONLY ENDPOINTS BELOW ===
  if (role !== 'admin') {
    return json({ error: 'Admin access required for this action.' }, 403);
  }

  // Seed production data (admin-only)
  if (method === 'POST' && pathname === '/api/admin/seed') {
    const body = (await req.json().catch(() => ({}))) as any;
    const overwrite = Boolean(body.overwrite);
    let groomsCount = 0;
    let familyCount = 0;
    if (Array.isArray(body.grooms)) {
      const existing = await readGrooms();
      if (existing.length === 0 || overwrite) {
        const normalized = body.grooms.map((g: any) => buildRecord(g, g.createdAt || undefined));
        await writeGrooms(normalized);
        groomsCount = normalized.length;
      }
    }
    if (Array.isArray(body.family)) {
      const existingFam = await readFamily();
      if (existingFam.length === 0 || overwrite) {
        await writeFamily(body.family);
        familyCount = body.family.length;
      }
    }
    if (body.syncConfig && typeof body.syncConfig === 'object') {
      await writeSyncConfig(body.syncConfig);
    }
    return json({ ok: true, groomsSeeded: groomsCount, familySeeded: familyCount });
  }

  // Parse raw biodata preview (regex live preview OR Gemini AI smart parse & image/PDF scan)
  if (method === 'POST' && pathname === '/api/parse') {
    const body = (await req.json().catch(() => ({}))) as any;
    const rawText = typeof body.rawText === 'string' ? body.rawText : '';
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    const hasText = rawText.trim().length > 0;
    const hasAttachments = attachments.length > 0;
    if (!hasText && !hasAttachments) {
      return json({ error: 'Provide rawText or upload an image/PDF' }, 400);
    }
    const apiKey = envGet('GEMINI_API_KEY') || envGet('GOOGLE_API_KEY');
    const aiAvailable = isGeminiConfigured(apiKey);

    if (body.useAi || hasAttachments) {
      if (!aiAvailable) {
        return json(
          {
            error:
              'GEMINI_API_KEY is not set in Netlify Environment Variables yet. Add GEMINI_API_KEY and redeploy to enable AI Smart Parse & Image Scan.',
            aiAvailable: false,
          },
          400
        );
      }
      try {
        const aiRes = await parseBiodatasWithGemini(rawText, {
          apiKey,
          model: envGet('GEMINI_MODEL') || undefined,
          attachments,
        });
        return json({
          count: aiRes.parsed.length,
          parsed: aiRes.parsed,
          aiUsed: true,
          aiAvailable: true,
          model: aiRes.model,
          mediaCount: aiRes.mediaCount || 0,
        });
      } catch (err: any) {
        return json(
          {
            error: err?.message || 'Gemini AI parsing failed. Try again or use standard parse.',
            aiAvailable: true,
          },
          502
        );
      }
    }

    const blocks = splitBulkBiodatas(rawText);
    const parsed = blocks.map((b) => parseBiodataText(b));
    return json({ count: parsed.length, parsed, aiUsed: false, aiAvailable });
  }

  // Create groom biodatas
  if (method === 'POST' && pathname === '/api/biodatas') {
    const body = (await req.json().catch(() => ({}))) as any;
    let toCreate: any[] = [];
    if (Array.isArray(body.items) && body.items.length > 0) {
      toCreate = body.items;
    } else if (typeof body.rawText === 'string' && body.rawText.trim()) {
      toCreate = splitBulkBiodatas(body.rawText).map((b) => parseBiodataText(b));
    } else {
      return json({ error: 'Provide either items[] or rawText' }, 400);
    }

    const existing = await readGrooms();
    const now = new Date().toISOString();
    const created = toCreate.map((inp) => buildRecord(inp, now));
    const next = [...created, ...existing];
    await writeGrooms(next);
    scheduleAutoSync(context);
    return json({ created, summary: getSummary(next) }, 201);
  }

  // Single biodata routes: PATCH / DELETE / reparse / queries / search / photos
  const idMatch = pathname.match(/^\/api\/biodatas\/([^/]+)(?:\/([^/]+)(?:\/([^/]+))?)?$/);
  if (idMatch) {
    const id = decodeURIComponent(idMatch[1]);
    const sub = idMatch[2];
    const subId = idMatch[3] ? decodeURIComponent(idMatch[3]) : undefined;

    const records = await readGrooms();
    const idx = records.findIndex((r) => r.id === id);
    if (idx === -1) return json({ error: 'Biodata not found' }, 404);
    const current = records[idx];

    if (!sub && method === 'PATCH') {
      const patch = (await req.json().catch(() => ({}))) as any;
      const now = new Date().toISOString();
      const nextStatus =
        patch.status && (VALID_STATUSES as readonly string[]).includes(patch.status)
          ? patch.status
          : current.status;
      const nextFor =
        patch.forPerson && (VALID_FOR_PERSON as readonly string[]).includes(patch.forPerson)
          ? patch.forPerson
          : current.forPerson || 'Both';

      const statusHistory = Array.isArray(current.statusHistory) ? [...current.statusHistory] : [];
      if (nextStatus !== current.status) {
        statusHistory.unshift({
          status: nextStatus,
          at: now,
          note: patch.statusNote || `Changed from ${current.status} to ${nextStatus}`,
        });
      }

      const nextDob = patch.dob !== undefined ? patch.dob : current.dob;
      const updated = {
        ...current,
        ...patch,
        id: current.id,
        createdAt: current.createdAt,
        updatedAt: now,
        status: nextStatus,
        forPerson: nextFor,
        dob: nextDob,
        age: patch.dob !== undefined ? calculateAge(nextDob) : (patch.age ?? current.age),
        profiles: {
          ...current.profiles,
          ...(patch.profiles || {}),
        },
        photos: patch.photos ?? current.photos ?? [],
        discoveredCandidates: patch.discoveredCandidates ?? current.discoveredCandidates,
        statusHistory,
      };
      delete updated.statusNote;
      records[idx] = updated;
      await writeGrooms(records);
      scheduleAutoSync(context);
      return json({ record: updated, summary: getSummary(records) });
    }

    if (!sub && method === 'DELETE') {
      // Also delete stored photos and documents for this groom
      for (const ph of current.photos || []) {
        if (ph.id) {
          await photoStore().delete(ph.id).catch(() => {});
        }
      }
      for (const doc of current.externalDocs || []) {
        if (doc.id) {
          await docStore().delete(doc.id).catch(() => {});
        }
      }
      const next = records.filter((r) => r.id !== id);
      await writeGrooms(next);
      scheduleAutoSync(context);
      return json({ ok: true, summary: getSummary(next) });
    }

    if (sub === 'reparse' && method === 'POST') {
      if (!current.rawText) return json({ record: current, summary: getSummary(records) });
      const body = (await req.json().catch(() => ({}))) as any;
      const apiKey = envGet('GEMINI_API_KEY') || envGet('GOOGLE_API_KEY');
      let parsed: any;
      let aiUsed = false;
      if (body.useAi) {
        if (!isGeminiConfigured(apiKey)) {
          return json(
            {
              error:
                'GEMINI_API_KEY is not set in Netlify Environment Variables yet. Add GEMINI_API_KEY to use AI Re-parse.',
            },
            400
          );
        }
        try {
          const aiRes = await parseBiodatasWithGemini(current.rawText, {
            apiKey,
            model: envGet('GEMINI_MODEL') || undefined,
          });
          parsed = aiRes.parsed[0] || parseBiodataText(current.rawText);
          aiUsed = true;
        } catch (err: any) {
          return json({ error: err?.message || 'Gemini AI re-parse failed.' }, 502);
        }
      } else {
        parsed = parseBiodataText(current.rawText);
      }
      const updated = {
        ...current,
        ...parsed,
        id: current.id,
        status: current.status,
        forPerson: current.forPerson || 'Both',
        notes: current.notes,
        profiles: current.profiles,
        photos: current.photos || [],
        discoveredCandidates: current.discoveredCandidates,
        lastSearchedAt: current.lastSearchedAt,
        createdAt: current.createdAt,
        statusHistory: current.statusHistory,
        updatedAt: new Date().toISOString(),
      };
      records[idx] = updated;
      await writeGrooms(records);
      scheduleAutoSync(context);
      return json({ record: updated, summary: getSummary(records), aiUsed });
    }

    if (sub === 'ai-summary' && method === 'POST') {
      const apiKey = envGet('GEMINI_API_KEY') || envGet('GOOGLE_API_KEY');
      if (!isGeminiConfigured(apiKey)) {
        return json(
          {
            error:
              'GEMINI_API_KEY is not set in Netlify Environment Variables yet. Add GEMINI_API_KEY to generate AI summaries.',
          },
          400
        );
      }
      try {
        // Fetch all uploaded photos from Netlify Blobs in parallel (fast!)
        const photoTargets = (current.photos || []).slice(0, 8).filter((ph: any) => ph?.id);
        const fetched = await Promise.all(
          photoTargets.map(async (ph: any) => {
            try {
              const entry = await photoStore().getWithMetadata(ph.id, { type: 'arrayBuffer' });
              if (!entry?.data) return null;
              const mimeType = (entry.metadata as any)?.contentType || 'image/jpeg';
              const base64 = Buffer.from(entry.data).toString('base64');
              return { base64, mimeType };
            } catch {
              return null;
            }
          })
        );
        const mediaItems = fetched.filter(
          (x): x is { base64: string; mimeType: string } => x !== null
        );

        const result = await generateCandidateSummaryWithGemini(current, mediaItems, {
          apiKey,
          model: envGet('GEMINI_MODEL') || undefined,
        });

        const updated = {
          ...current,
          aiSummary: result.summary,
          aiSummaryVisibleToFamily: Boolean(current.aiSummaryVisibleToFamily),
          updatedAt: new Date().toISOString(),
        };
        records[idx] = updated;
        await writeGrooms(records);
        scheduleAutoSync(context);
        return json({
          record: updated,
          summary: getSummary(records),
          imagesAnalyzed: result.imagesAnalyzed,
          model: result.model,
        });
      } catch (err: any) {
        return json(
          { error: err?.message || 'Gemini AI summary generation failed.' },
          502
        );
      }
    }

    if (sub === 'external-summary' && subId === 'parse' && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as any;
      const rawText = typeof body.rawText === 'string' ? body.rawText : '';
      const attachments = Array.isArray(body.attachments) ? body.attachments : [];
      const useAi = body.useAi !== false;
      const save = Boolean(body.save);
      const hasText = rawText.trim().length > 0;
      const hasAttachments = attachments.length > 0;
      if (!hasText && !hasAttachments) {
        return json({ error: 'Paste external summary text or attach a file/image.' }, 400);
      }

      const apiKey = envGet('GEMINI_API_KEY') || envGet('GOOGLE_API_KEY');
      const aiAvailable = isGeminiConfigured(apiKey);

      try {
        let report: any;
        let aiUsed = false;
        let model = 'markdown-parser';

        if (useAi || hasAttachments) {
          if (!aiAvailable) {
            return json(
              {
                error:
                  'GEMINI_API_KEY is not set in Netlify Environment Variables yet. Add GEMINI_API_KEY or use Quick Markdown Format.',
                aiAvailable: false,
              },
              400
            );
          }
          const aiRes = await parseExternalSummaryWithGemini(rawText, current, {
            apiKey,
            model: envGet('GEMINI_MODEL') || undefined,
            attachments,
          });
          report = aiRes.report;
          aiUsed = true;
          model = aiRes.model;
        } else {
          report = parseExternalSummaryFallback(rawText, current.name);
        }

        if (save) {
          const visible =
            typeof current.externalSummaryVisibleToFamily === 'boolean'
              ? current.externalSummaryVisibleToFamily
              : true;
          const updated = {
            ...current,
            externalSummary: report,
            externalSummaryVisibleToFamily: visible,
            updatedAt: new Date().toISOString(),
          };
          records[idx] = updated;
          await writeGrooms(records);
          scheduleAutoSync(context);
          return json({
            report,
            record: updated,
            summary: getSummary(records),
            aiUsed,
            aiAvailable,
            model,
          });
        }

        return json({ report, aiUsed, aiAvailable, model });
      } catch (err: any) {
        return json(
          { error: err?.message || 'Could not parse external summary.', aiAvailable },
          502
        );
      }
    }

    if (sub === 'queries' && method === 'GET') {
      return json(buildSmartQueries(current));
    }

    if (sub === 'search' && method === 'POST') {
      const result = await searchProfilesForBiodata(current);
      const updated = {
        ...current,
        discoveredCandidates: result.candidates,
        lastSearchedAt: result.searchedAt,
        updatedAt: new Date().toISOString(),
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({
        record: updated,
        smartQueries: result.smartQueries,
        candidates: result.candidates,
        note: result.note,
        searchedAt: result.searchedAt,
      });
    }

    if (sub === 'photos' && !subId && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as any;
      const dataUrl = String(body.dataUrl || '');
      const caption = String(body.caption || '').trim();
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return json({ error: 'Invalid image format. Please upload JPG, PNG, or WebP.' }, 400);
      }
      const contentType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.byteLength > 4.5 * 1024 * 1024) {
        return json({ error: 'Image is too large (max 4.5 MB).' }, 400);
      }
      const photoId = `${id}_${crypto.randomUUID()}`;
      const uploadedAt = new Date().toISOString();
      await photoStore().set(photoId, buffer, {
        metadata: { contentType, groomId: id, caption, uploadedAt },
      });
      const photoMeta = { id: photoId, caption, uploadedAt };
      const updated = {
        ...current,
        photos: [...(current.photos || []), photoMeta],
        updatedAt: uploadedAt,
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({ record: updated, photo: photoMeta }, 201);
    }

    if (sub === 'photos' && subId && method === 'DELETE') {
      await photoStore().delete(subId).catch(() => {});
      const updated = {
        ...current,
        photos: (current.photos || []).filter((p: any) => p.id !== subId),
        updatedAt: new Date().toISOString(),
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({ record: updated });
    }

    if (sub === 'docs' && !subId && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as any;
      const dataUrl = String(body.dataUrl || '');
      const rawName = String(body.name || 'document').trim();
      const label = String(body.label || '').trim() || rawName.replace(/\.[^.]+$/, '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (!match) {
        return json({ error: 'Invalid file format.' }, 400);
      }
      const contentType = match[1].toLowerCase();
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.byteLength > 4.5 * 1024 * 1024) {
        return json({ error: 'Document is too large (max 4.5 MB per file).' }, 400);
      }
      const docId = `doc_${id}_${crypto.randomUUID()}`;
      const uploadedAt = new Date().toISOString();
      await docStore().set(docId, buffer, {
        metadata: {
          contentType,
          name: rawName,
          label,
          groomId: id,
          size: buffer.byteLength,
          uploadedAt,
        },
      });
      const docMeta = {
        id: docId,
        name: rawName,
        label,
        mimeType: contentType,
        size: buffer.byteLength,
        uploadedAt,
      };
      const hadAnythingBefore =
        Boolean(current.externalSummary) || (current.externalDocs || []).length > 0;
      const visible = hadAnythingBefore
        ? Boolean(current.externalSummaryVisibleToFamily)
        : true;
      const updated = {
        ...current,
        externalDocs: [...(current.externalDocs || []), docMeta],
        externalSummaryVisibleToFamily: visible,
        updatedAt: uploadedAt,
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({ record: updated, doc: docMeta }, 201);
    }

    if (sub === 'docs' && subId && method === 'PATCH') {
      const body = (await req.json().catch(() => ({}))) as any;
      const label = String(body.label || '').trim();
      if (!label) return json({ error: 'Document label cannot be empty.' }, 400);
      const updated = {
        ...current,
        externalDocs: (current.externalDocs || []).map((d: any) =>
          d.id === subId ? { ...d, label } : d
        ),
        updatedAt: new Date().toISOString(),
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({ record: updated });
    }

    if (sub === 'docs' && subId && method === 'DELETE') {
      await docStore().delete(subId).catch(() => {});
      const updated = {
        ...current,
        externalDocs: (current.externalDocs || []).filter((d: any) => d.id !== subId),
        updatedAt: new Date().toISOString(),
      };
      records[idx] = updated;
      await writeGrooms(records);
      return json({ record: updated });
    }
  }

  // Family biodatas update & photo upload/delete (admin-only)
  const famMatch = pathname.match(/^\/api\/family-biodatas\/([^/]+)(?:\/([^/]+)(?:\/([^/]+))?)?$/);
  if (famMatch) {
    const famId = decodeURIComponent(famMatch[1]);
    const sub = famMatch[2];
    const subId = famMatch[3] ? decodeURIComponent(famMatch[3]) : undefined;

    const list = await readFamily();
    const idx = list.findIndex((p) => p.id === famId);
    if (idx === -1) return json({ error: 'Family biodata not found' }, 404);
    const current = list[idx];

    if (!sub && method === 'PATCH') {
      const patch = (await req.json().catch(() => ({}))) as any;
      const nextDob = patch.dob !== undefined ? patch.dob : current.dob;
      const updated = {
        ...current,
        ...patch,
        id: current.id,
        dob: nextDob,
        age: calculateAge(nextDob),
        photos: patch.photos ?? current.photos ?? [],
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      await writeFamily(list);
      scheduleAutoSync(context);
      return json({ profile: updated });
    }

    if (sub === 'photos' && !subId && method === 'POST') {
      const body = (await req.json().catch(() => ({}))) as any;
      const dataUrl = String(body.dataUrl || '');
      const caption = String(body.caption || '').trim();
      const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
      if (!match) {
        return json({ error: 'Invalid image format. Please upload JPG, PNG, or WebP.' }, 400);
      }
      const contentType = match[1];
      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.byteLength > 4.5 * 1024 * 1024) {
        return json({ error: 'Image is too large (max 4.5 MB).' }, 400);
      }
      const photoId = `family_${famId}_${crypto.randomUUID()}`;
      const uploadedAt = new Date().toISOString();
      await photoStore().set(photoId, buffer, {
        metadata: { contentType, familyId: famId, caption, uploadedAt },
      });
      const photoMeta = { id: photoId, caption, uploadedAt };
      const updated = {
        ...current,
        photos: [...(current.photos || []), photoMeta],
        updatedAt: uploadedAt,
      };
      list[idx] = updated;
      await writeFamily(list);
      return json({ profile: updated, photo: photoMeta }, 201);
    }

    if (sub === 'photos' && subId && method === 'DELETE') {
      await photoStore().delete(subId).catch(() => {});
      const updated = {
        ...current,
        photos: (current.photos || []).filter((p: any) => p.id !== subId),
        updatedAt: new Date().toISOString(),
      };
      list[idx] = updated;
      await writeFamily(list);
      return json({ profile: updated });
    }
  }

  // Export CSV (admin-only)
  if (method === 'GET' && pathname === '/api/export/csv') {
    const records = await readGrooms();
    const rows = buildGroomRows(records);
    const csv = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
    return new Response('\uFEFF' + csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="biodata-tracker.csv"',
      },
    });
  }

  // Sync routes (admin-only)
  if (method === 'GET' && pathname === '/api/sync/status') {
    return json({
      config: await readSyncConfig(),
      appsScriptTemplate: getAppsScriptTemplate(),
    });
  }

  if (method === 'PATCH' && pathname === '/api/sync/config') {
    const body = (await req.json().catch(() => ({}))) as any;
    const patch: Record<string, any> = {};
    if (typeof body.autoSync === 'boolean') patch.autoSync = body.autoSync;
    if (typeof body.spreadsheetId === 'string' && body.spreadsheetId.trim()) {
      patch.spreadsheetId = body.spreadsheetId.trim();
    }
    if (typeof body.appsScriptWebhookUrl === 'string') {
      patch.appsScriptWebhookUrl = body.appsScriptWebhookUrl.trim();
    }
    const config = await writeSyncConfig(patch);
    return json({ config });
  }

  if (method === 'POST' && pathname === '/api/sync/push') {
    try {
      const result = await pushToWebhook();
      return json(result);
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Sync failed', config: await readSyncConfig() },
        500
      );
    }
  }

  if (method === 'POST' && pathname === '/api/sync/pull') {
    try {
      const result = await pullFromWebhook();
      return json(result);
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Pull failed', config: await readSyncConfig() },
        500
      );
    }
  }

  return json({ error: 'Not found' }, 404);
}

export const config: Config = {
  path: '/api/*',
};
