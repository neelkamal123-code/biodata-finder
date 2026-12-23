import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile();
} catch {
  // .env is optional
}

import { buildSmartQueries, parseBiodataText, splitBulkBiodatas } from './parser.js';
import {
  generateCandidateSummaryWithGemini,
  isGeminiConfigured,
  parseBiodatasWithGemini,
  parseExternalSummaryFallback,
  parseExternalSummaryWithGemini,
} from './aiParser.js';
import { searchProfilesForBiodata } from './searchService.js';
import {
  VALID_STATUSES,
  createRecords,
  deleteRecord,
  exportToCsv,
  getById,
  getSummary,
  readAll,
  reparseRecord,
  updateRecord,
} from './store.js';
import { readFamilyAll, updateFamilyBiodata } from './familyStore.js';
import {
  getAppsScriptTemplate,
  getSyncConfig,
  pullFromGoogleSheets,
  pushToGoogleSheets,
  saveSyncConfig,
  triggerAutoSyncIfEnabled,
} from './sheetsSync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PHOTOS_DIR = path.resolve(__dirname, '../data/photos');
if (!fs.existsSync(PHOTOS_DIR)) fs.mkdirSync(PHOTOS_DIR, { recursive: true });

const DOCS_DIR = path.resolve(__dirname, '../data/docs');
if (!fs.existsSync(DOCS_DIR)) fs.mkdirSync(DOCS_DIR, { recursive: true });

const INLINE_SAFE_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'text/plain',
]);

function sanitizeDownloadFilename(name) {
  return String(name || 'document')
    .replace(/["\\\r\n/]/g, '_')
    .trim()
    .slice(0, 120) || 'document';
}

const COOKIE_NAME = 'bt_session';
const SESSION_MAX_AGE = 60 * 60 * 24 * 30;
const SESSION_SECRET = process.env.SESSION_SECRET || 'local-dev-session-secret';

function safeEqual(a, b) {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signToken(role) {
  const payload = Buffer.from(
    JSON.stringify({ role, exp: Date.now() + SESSION_MAX_AGE * 1000 }),
    'utf-8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token) return 'none';
  const parts = token.split('.');
  if (parts.length !== 2) return 'none';
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  if (!safeEqual(sig, expected)) return 'none';
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return 'none';
    return parsed.role === 'admin' || parsed.role === 'viewer' ? parsed.role : 'none';
  } catch {
    return 'none';
  }
}

function getRole(req) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k === COOKIE_NAME) return verifyToken(decodeURIComponent(v));
  }
  return 'none';
}

function setSessionCookie(res, role) {
  if (role === 'none') {
    res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`);
  } else {
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${encodeURIComponent(signToken(role))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MAX_AGE}`
    );
  }
}

function requireViewer(req, res, next) {
  const role = getRole(req);
  if (role === 'none') {
    return res.status(401).json({ error: 'Please enter the family PIN to view this page.' });
  }
  req.userRole = role;
  next();
}

function requireAdmin(req, res, next) {
  const role = getRole(req);
  if (role === 'none') {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  req.userRole = role;
  next();
}

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, runtime: 'local-express', storage: 'local-json' });
});

app.get('/api/auth/me', (req, res) => {
  res.json({ role: getRole(req) });
});

app.post('/api/auth/login', (req, res) => {
  const code = String(req.body?.code || '').trim();
  const adminPassword = process.env.ADMIN_PASSWORD || 'kalilinux';
  const familyPin = process.env.FAMILY_PIN || '4207';

  if (code && safeEqual(code, adminPassword)) {
    setSessionCookie(res, 'admin');
    return res.json({ ok: true, role: 'admin' });
  }
  if (code && safeEqual(code, familyPin)) {
    setSessionCookie(res, 'viewer');
    return res.json({ ok: true, role: 'viewer' });
  }
  return res.status(401).json({ error: 'Incorrect PIN or password. Please try again.' });
});

app.post('/api/auth/downgrade', requireViewer, (_req, res) => {
  setSessionCookie(res, 'viewer');
  res.json({ ok: true, role: 'viewer' });
});

app.post('/api/auth/logout', (_req, res) => {
  setSessionCookie(res, 'none');
  res.json({ ok: true, role: 'none' });
});

// Viewer + Admin read routes
app.get('/api/biodatas', requireViewer, (req, res) => {
  const records = readAll();
  const out =
    req.userRole === 'admin'
      ? records
      : records.map((r) => ({
          ...r,
          aiSummary: r.aiSummaryVisibleToFamily ? r.aiSummary || null : null,
          aiSummaryVisibleToFamily: Boolean(r.aiSummaryVisibleToFamily),
          externalSummary: r.externalSummaryVisibleToFamily ? r.externalSummary || null : null,
          externalSummaryVisibleToFamily: Boolean(r.externalSummaryVisibleToFamily),
          externalDocs: r.externalSummaryVisibleToFamily ? r.externalDocs || [] : [],
          discoveredCandidates: { linkedin: [], facebook: [], instagram: [], google: [] },
        }));
  res.json({ records: out, summary: getSummary(records), statuses: VALID_STATUSES, role: req.userRole });
});

app.get('/api/family-biodatas', requireViewer, (_req, res) => {
  res.json({ profiles: readFamilyAll() });
});

app.get('/api/photos/:photoId', requireViewer, (req, res) => {
  const safeId = path.basename(req.params.photoId);
  const metaPath = path.join(PHOTOS_DIR, `${safeId}.meta.json`);
  const imgPath = path.join(PHOTOS_DIR, `${safeId}.bin`);
  if (!fs.existsSync(imgPath)) return res.status(404).send('Photo not found');
  let contentType = 'image/jpeg';
  if (fs.existsSync(metaPath)) {
    try {
      contentType = JSON.parse(fs.readFileSync(metaPath, 'utf-8')).contentType || 'image/jpeg';
    } catch {
      // default
    }
  }
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  fs.createReadStream(imgPath).pipe(res);
});

app.get('/api/docs/:docId', requireViewer, (req, res) => {
  const docId = req.params.docId;
  const safeId = path.basename(docId);
  const metaPath = path.join(DOCS_DIR, `${safeId}.meta.json`);
  const binPath = path.join(DOCS_DIR, `${safeId}.bin`);
  if (!fs.existsSync(binPath)) return res.status(404).send('Document not found');

  let meta = { contentType: 'application/octet-stream', name: 'document', groomId: '' };
  if (fs.existsSync(metaPath)) {
    try {
      meta = { ...meta, ...JSON.parse(fs.readFileSync(metaPath, 'utf-8')) };
    } catch {
      // default
    }
  }

  if (req.userRole !== 'admin') {
    const owner = readAll().find((r) =>
      (r.externalDocs || []).some((d) => d.id === docId)
    );
    if (!owner || !owner.externalSummaryVisibleToFamily) {
      return res.status(403).send('Document is not shared with family viewers');
    }
  }

  const contentType = meta.contentType || 'application/octet-stream';
  const safeName = sanitizeDownloadFilename(meta.name);
  const forceDownload = req.query.download === '1';
  const disposition =
    !forceDownload && INLINE_SAFE_MIME_TYPES.has(contentType.toLowerCase())
      ? 'inline'
      : 'attachment';

  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${disposition}; filename="${safeName}"`);
  res.setHeader('Cache-Control', 'private, max-age=86400');
  fs.createReadStream(binPath).pipe(res);
});

// Admin-only routes
app.post('/api/parse', requireAdmin, async (req, res) => {
  const { rawText = '', attachments = [], useAi } = req.body || {};
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  const hasText = typeof rawText === 'string' && rawText.trim().length > 0;
  if (!hasText && !hasAttachments) {
    return res.status(400).json({ error: 'Provide rawText or upload an image/PDF' });
  }
  const aiAvailable = isGeminiConfigured();

  if (useAi || hasAttachments) {
    if (!aiAvailable) {
      return res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY to your .env (or Netlify Environment Variables) to enable AI Smart Parse & Image Scan.',
        aiAvailable: false,
      });
    }
    try {
      const aiRes = await parseBiodatasWithGemini(hasText ? rawText : '', {
        attachments: hasAttachments ? attachments : [],
      });
      return res.json({
        count: aiRes.parsed.length,
        parsed: aiRes.parsed,
        aiUsed: true,
        aiAvailable: true,
        model: aiRes.model,
        mediaCount: aiRes.mediaCount || 0,
      });
    } catch (err) {
      return res.status(502).json({
        error: err?.message || 'Gemini AI parsing failed.',
        aiAvailable: true,
      });
    }
  }

  const blocks = splitBulkBiodatas(rawText);
  const parsed = blocks.map((block) => parseBiodataText(block));
  res.json({ count: parsed.length, parsed, aiUsed: false, aiAvailable });
});

app.post('/api/biodatas', requireAdmin, (req, res) => {
  const { items, rawText } = req.body || {};
  let toCreate = [];
  if (Array.isArray(items) && items.length > 0) {
    toCreate = items;
  } else if (typeof rawText === 'string' && rawText.trim()) {
    toCreate = splitBulkBiodatas(rawText).map((b) => parseBiodataText(b));
  } else {
    return res.status(400).json({ error: 'Provide either items[] or rawText' });
  }
  const created = createRecords(toCreate);
  const all = readAll();
  triggerAutoSyncIfEnabled();
  res.status(201).json({ created, summary: getSummary(all) });
});

app.patch('/api/biodatas/:id', requireAdmin, (req, res) => {
  const updated = updateRecord(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Biodata not found' });
  const all = readAll();
  triggerAutoSyncIfEnabled();
  res.json({ record: updated, summary: getSummary(all) });
});

app.delete('/api/biodatas/:id', requireAdmin, (req, res) => {
  const existing = getById(req.params.id);
  if (existing?.photos) {
    for (const ph of existing.photos) {
      const safeId = path.basename(ph.id || '');
      try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.bin`)); } catch {}
      try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.meta.json`)); } catch {}
    }
  }
  if (existing?.externalDocs) {
    for (const doc of existing.externalDocs) {
      const safeId = path.basename(doc.id || '');
      try { fs.unlinkSync(path.join(DOCS_DIR, `${safeId}.bin`)); } catch {}
      try { fs.unlinkSync(path.join(DOCS_DIR, `${safeId}.meta.json`)); } catch {}
    }
  }
  const deleted = deleteRecord(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Biodata not found' });
  const all = readAll();
  triggerAutoSyncIfEnabled();
  res.json({ ok: true, summary: getSummary(all) });
});

app.post('/api/biodatas/:id/reparse', requireAdmin, async (req, res) => {
  const { useAi } = req.body || {};
  if (useAi) {
    const existing = getById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Biodata not found' });
    if (!existing.rawText) {
      return res.json({ record: existing, summary: getSummary(readAll()), aiUsed: false });
    }
    if (!isGeminiConfigured()) {
      return res.status(400).json({
        error:
          'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in .env or Netlify Environment Variables.',
      });
    }
    try {
      const aiRes = await parseBiodatasWithGemini(existing.rawText);
      const parsed = aiRes.parsed[0];
      const updated = parsed ? updateRecord(existing.id, parsed) : existing;
      const all = readAll();
      triggerAutoSyncIfEnabled();
      return res.json({ record: updated, summary: getSummary(all), aiUsed: true });
    } catch (err) {
      return res.status(502).json({ error: err?.message || 'Gemini AI re-parse failed.' });
    }
  }

  const updated = reparseRecord(req.params.id);
  if (!updated) return res.status(404).json({ error: 'Biodata not found' });
  const all = readAll();
  triggerAutoSyncIfEnabled();
  res.json({ record: updated, summary: getSummary(all), aiUsed: false });
});

app.post('/api/biodatas/:id/ai-summary', requireAdmin, async (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  if (!isGeminiConfigured()) {
    return res.status(400).json({
      error:
        'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in .env or Netlify Environment Variables.',
    });
  }
  try {
    const mediaItems = [];
    for (const ph of (record.photos || []).slice(0, 8)) {
      const safeId = path.basename(ph.id || '');
      const imgPath = path.join(PHOTOS_DIR, `${safeId}.bin`);
      const metaPath = path.join(PHOTOS_DIR, `${safeId}.meta.json`);
      if (!fs.existsSync(imgPath)) continue;
      let mimeType = 'image/jpeg';
      if (fs.existsSync(metaPath)) {
        try {
          mimeType = JSON.parse(fs.readFileSync(metaPath, 'utf-8')).contentType || 'image/jpeg';
        } catch {}
      }
      const base64 = fs.readFileSync(imgPath).toString('base64');
      mediaItems.push({ base64, mimeType });
    }

    const result = await generateCandidateSummaryWithGemini(record, mediaItems);
    const updated = updateRecord(record.id, {
      aiSummary: result.summary,
      aiSummaryVisibleToFamily: Boolean(record.aiSummaryVisibleToFamily),
    });
    const all = readAll();
    triggerAutoSyncIfEnabled();
    res.json({
      record: updated,
      summary: getSummary(all),
      imagesAnalyzed: result.imagesAnalyzed,
      model: result.model,
    });
  } catch (err) {
    res.status(502).json({ error: err?.message || 'AI summary generation failed.' });
  }
});

app.post('/api/biodatas/:id/external-summary/parse', requireAdmin, async (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });

  const { rawText = '', useAi = true, attachments = [], save = false } = req.body || {};
  const hasText = typeof rawText === 'string' && rawText.trim().length > 0;
  const hasAttachments = Array.isArray(attachments) && attachments.length > 0;
  if (!hasText && !hasAttachments) {
    return res.status(400).json({ error: 'Paste external summary text or attach a file/image.' });
  }

  const aiAvailable = isGeminiConfigured();

  try {
    let report;
    let aiUsed = false;
    let model = 'markdown-parser';

    if (useAi || hasAttachments) {
      if (!aiAvailable) {
        return res.status(400).json({
          error:
            'GEMINI_API_KEY is not configured yet. Add GEMINI_API_KEY in .env (or Netlify Environment Variables), or use Quick Markdown Format.',
          aiAvailable: false,
        });
      }
      const aiRes = await parseExternalSummaryWithGemini(hasText ? rawText : '', record, {
        attachments: hasAttachments ? attachments : [],
      });
      report = aiRes.report;
      aiUsed = true;
      model = aiRes.model;
    } else {
      report = parseExternalSummaryFallback(rawText, record.name);
    }

    if (save) {
      const visible =
        typeof record.externalSummaryVisibleToFamily === 'boolean'
          ? record.externalSummaryVisibleToFamily
          : true;
      const updated = updateRecord(record.id, {
        externalSummary: report,
        externalSummaryVisibleToFamily: visible,
      });
      const all = readAll();
      triggerAutoSyncIfEnabled();
      return res.json({
        report,
        record: updated,
        summary: getSummary(all),
        aiUsed,
        aiAvailable,
        model,
      });
    }

    return res.json({ report, aiUsed, aiAvailable, model });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || 'Could not parse external summary.',
      aiAvailable,
    });
  }
});

app.get('/api/biodatas/:id/queries', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  res.json(buildSmartQueries(record));
});

app.post('/api/biodatas/:id/search', requireAdmin, async (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  try {
    const result = await searchProfilesForBiodata(record);
    const updated = updateRecord(record.id, {
      discoveredCandidates: result.candidates,
      lastSearchedAt: result.searchedAt,
    });
    res.json({
      record: updated,
      smartQueries: result.smartQueries,
      candidates: result.candidates,
      note: result.note,
      searchedAt: result.searchedAt,
    });
  } catch (err) {
    res.status(500).json({ error: 'Profile search failed', details: err.message });
  }
});

app.post('/api/biodatas/:id/photos', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  const dataUrl = String(req.body?.dataUrl || '');
  const caption = String(req.body?.caption || '').trim();
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return res.status(400).json({ error: 'Invalid image format.' });
  const contentType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const photoId = `${record.id}_${crypto.randomUUID()}`;
  fs.writeFileSync(path.join(PHOTOS_DIR, `${photoId}.bin`), buffer);
  fs.writeFileSync(
    path.join(PHOTOS_DIR, `${photoId}.meta.json`),
    JSON.stringify({ contentType, caption })
  );
  const photoMeta = { id: photoId, caption, uploadedAt: new Date().toISOString() };
  const updated = updateRecord(record.id, {
    photos: [...(record.photos || []), photoMeta],
  });
  res.status(201).json({ record: updated, photo: photoMeta });
});

app.delete('/api/biodatas/:id/photos/:photoId', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  const safeId = path.basename(req.params.photoId);
  try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.bin`)); } catch {}
  try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.meta.json`)); } catch {}
  const updated = updateRecord(record.id, {
    photos: (record.photos || []).filter((p) => p.id !== req.params.photoId),
  });
  res.json({ record: updated });
});

app.post('/api/biodatas/:id/docs', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  const dataUrl = String(req.body?.dataUrl || '');
  const rawName = String(req.body?.name || 'document').trim();
  const label = String(req.body?.label || '').trim() || rawName.replace(/\.[^.]+$/, '');
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return res.status(400).json({ error: 'Invalid file format.' });

  const contentType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.byteLength > 4.5 * 1024 * 1024) {
    return res.status(400).json({ error: 'Document is too large (max 4.5 MB per file).' });
  }

  const docId = `doc_${record.id}_${crypto.randomUUID()}`;
  const uploadedAt = new Date().toISOString();
  fs.writeFileSync(path.join(DOCS_DIR, `${docId}.bin`), buffer);
  fs.writeFileSync(
    path.join(DOCS_DIR, `${docId}.meta.json`),
    JSON.stringify({ contentType, name: rawName, label, groomId: record.id, size: buffer.byteLength, uploadedAt })
  );

  const docMeta = {
    id: docId,
    name: rawName,
    label,
    mimeType: contentType,
    size: buffer.byteLength,
    uploadedAt,
  };
  const hadAnythingBefore =
    Boolean(record.externalSummary) || (record.externalDocs || []).length > 0;
  const visible = hadAnythingBefore
    ? Boolean(record.externalSummaryVisibleToFamily)
    : true;
  const updated = updateRecord(record.id, {
    externalDocs: [...(record.externalDocs || []), docMeta],
    externalSummaryVisibleToFamily: visible,
  });
  res.status(201).json({ record: updated, doc: docMeta });
});

app.patch('/api/biodatas/:id/docs/:docId', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  const label = String(req.body?.label || '').trim();
  if (!label) return res.status(400).json({ error: 'Document label cannot be empty.' });
  const updated = updateRecord(record.id, {
    externalDocs: (record.externalDocs || []).map((d) =>
      d.id === req.params.docId ? { ...d, label } : d
    ),
  });
  res.json({ record: updated });
});

app.delete('/api/biodatas/:id/docs/:docId', requireAdmin, (req, res) => {
  const record = getById(req.params.id);
  if (!record) return res.status(404).json({ error: 'Biodata not found' });
  const safeId = path.basename(req.params.docId);
  try { fs.unlinkSync(path.join(DOCS_DIR, `${safeId}.bin`)); } catch {}
  try { fs.unlinkSync(path.join(DOCS_DIR, `${safeId}.meta.json`)); } catch {}
  const updated = updateRecord(record.id, {
    externalDocs: (record.externalDocs || []).filter((d) => d.id !== req.params.docId),
  });
  res.json({ record: updated });
});

app.patch('/api/family-biodatas/:id', requireAdmin, (req, res) => {
  const updated = updateFamilyBiodata(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Family biodata not found' });
  triggerAutoSyncIfEnabled();
  res.json({ profile: updated });
});

app.post('/api/family-biodatas/:id/photos', requireAdmin, (req, res) => {
  const list = readFamilyAll();
  const current = list.find((p) => p.id === req.params.id);
  if (!current) return res.status(404).json({ error: 'Family biodata not found' });
  const dataUrl = String(req.body?.dataUrl || '');
  const caption = String(req.body?.caption || '').trim();
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return res.status(400).json({ error: 'Invalid image format.' });
  const contentType = match[1];
  const buffer = Buffer.from(match[2], 'base64');
  const photoId = `family_${current.id}_${crypto.randomUUID()}`;
  fs.writeFileSync(path.join(PHOTOS_DIR, `${photoId}.bin`), buffer);
  fs.writeFileSync(
    path.join(PHOTOS_DIR, `${photoId}.meta.json`),
    JSON.stringify({ contentType, caption })
  );
  const photoMeta = { id: photoId, caption, uploadedAt: new Date().toISOString() };
  const updated = updateFamilyBiodata(current.id, {
    photos: [...(current.photos || []), photoMeta],
  });
  res.status(201).json({ profile: updated, photo: photoMeta });
});

app.delete('/api/family-biodatas/:id/photos/:photoId', requireAdmin, (req, res) => {
  const list = readFamilyAll();
  const current = list.find((p) => p.id === req.params.id);
  if (!current) return res.status(404).json({ error: 'Family biodata not found' });
  const safeId = path.basename(req.params.photoId);
  try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.bin`)); } catch {}
  try { fs.unlinkSync(path.join(PHOTOS_DIR, `${safeId}.meta.json`)); } catch {}
  const updated = updateFamilyBiodata(current.id, {
    photos: (current.photos || []).filter((p) => p.id !== req.params.photoId),
  });
  res.json({ profile: updated });
});

app.get('/api/export/csv', requireAdmin, (_req, res) => {
  const records = readAll();
  const csv = exportToCsv(records);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="biodata-tracker.csv"');
  res.send('\uFEFF' + csv);
});

app.get('/api/sync/status', requireAdmin, (_req, res) => {
  res.json({
    config: getSyncConfig(),
    appsScriptTemplate: getAppsScriptTemplate(),
  });
});

app.patch('/api/sync/config', requireAdmin, (req, res) => {
  const { autoSync, spreadsheetId, appsScriptWebhookUrl } = req.body || {};
  const patch = {};
  if (typeof autoSync === 'boolean') patch.autoSync = autoSync;
  if (typeof spreadsheetId === 'string' && spreadsheetId.trim()) {
    patch.spreadsheetId = spreadsheetId.trim();
  }
  if (typeof appsScriptWebhookUrl === 'string') {
    patch.appsScriptWebhookUrl = appsScriptWebhookUrl.trim();
  }
  res.json({ config: saveSyncConfig(patch) });
});

app.post('/api/sync/push', requireAdmin, async (_req, res) => {
  try {
    res.json(await pushToGoogleSheets());
  } catch (err) {
    res.status(500).json({ error: err.message, config: getSyncConfig() });
  }
});

app.post('/api/sync/pull', requireAdmin, async (_req, res) => {
  try {
    const result = await pullFromGoogleSheets();
    res.json({ ...result, summary: getSummary(result.records), config: getSyncConfig() });
  } catch (err) {
    res.status(500).json({ error: err.message, config: getSyncConfig() });
  }
});

const distDir = path.resolve(__dirname, '../dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`Biodata Finder API running at http://localhost:${PORT}`);
});
