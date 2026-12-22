import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { VALID_FOR_PERSON, VALID_STATUSES, readAll, writeAll } from './store.js';
import { readFamilyAll } from './familyStore.js';

const execFileAsync = promisify(execFile);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
const SYNC_CONFIG_FILE = path.join(DATA_DIR, 'sync-config.json');

const DEFAULT_CONFIG = {
  account: 'ontheground007@gmail.com',
  folderId: '1vSpaCwfpwqTm4dS9ZVwPUwfpb63tsr5K',
  folderName: 'shweta suchita biodata',
  folderUrl: 'https://drive.google.com/drive/folders/1vSpaCwfpwqTm4dS9ZVwPUwfpb63tsr5K',
  spreadsheetId: '1y8JMbJtPIDYeAuVoOTzirv5288uj924yF6qfXselN6E',
  spreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/1y8JMbJtPIDYeAuVoOTzirv5288uj924yF6qfXselN6E/edit',
  autoSync: true,
  appsScriptWebhookUrl: '',
  lastSyncedAt: null,
  lastSyncStatus: null,
  lastSyncError: null,
};

export const GROOM_SHEET_HEADERS = [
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

export const FAMILY_SHEET_HEADERS = [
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

export function getSyncConfig() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SYNC_CONFIG_FILE)) {
    saveSyncConfig(DEFAULT_CONFIG);
    return { ...DEFAULT_CONFIG };
  }
  try {
    const raw = fs.readFileSync(SYNC_CONFIG_FILE, 'utf-8');
    return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_CONFIG };
  }
}

export function saveSyncConfig(patch) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  let current = { ...DEFAULT_CONFIG };
  if (fs.existsSync(SYNC_CONFIG_FILE)) {
    try {
      current = { ...current, ...JSON.parse(fs.readFileSync(SYNC_CONFIG_FILE, 'utf-8')) };
    } catch {
      // keep default
    }
  }
  const next = { ...current, ...patch };
  if (next.spreadsheetId) {
    next.spreadsheetUrl = `https://docs.google.com/spreadsheets/d/${next.spreadsheetId}/edit`;
  }
  if (next.folderId) {
    next.folderUrl = `https://drive.google.com/drive/folders/${next.folderId}`;
  }
  const tmp = `${SYNC_CONFIG_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2), 'utf-8');
  fs.renameSync(tmp, SYNC_CONFIG_FILE);
  return next;
}

function buildGroomRows(records) {
  return [
    GROOM_SHEET_HEADERS,
    ...records.map((r) => [
      r.name || '',
      r.forPerson || 'Both',
      r.status || 'Pending',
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

function buildFamilyRows(profiles) {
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
      (p.educationItems || []).map((e) => `${e.label}: ${e.value}`).join('\n'),
      p.qualifications || '',
      (p.careerItems || []).map((c) => `${c.label}: ${c.value}`).join('\n'),
      p.father || '',
      p.mother || '',
      (p.siblingItems || []).map((s) => `${s.label}: ${s.value}`).join('\n'),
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

async function runGsheets(args, account) {
  const env = { ...process.env, AGY_ACCOUNT: account || 'ontheground007@gmail.com' };
  const isWin = process.platform === 'win32';
  const { stdout, stderr } = await execFileAsync(
    isWin ? 'cmd.exe' : 'gsheets',
    isWin ? ['/c', 'gsheets', ...args] : args,
    { env, timeout: 30000, maxBuffer: 10 * 1024 * 1024 }
  );
  return { stdout, stderr };
}

let syncInFlight = null;
let pendingSyncQueued = false;

export async function pushToGoogleSheets() {
  if (syncInFlight) {
    pendingSyncQueued = true;
    return syncInFlight;
  }

  syncInFlight = (async () => {
    const config = getSyncConfig();
    if (!config.spreadsheetId) {
      throw new Error('No Google Spreadsheet ID configured');
    }

    const grooms = readAll();
    const family = readFamilyAll();
    const groomRows = buildGroomRows(grooms);
    const familyRows = buildFamilyRows(family);

    // Clear trailing old rows smoothly by padding a few blank rows if records were deleted
    const paddedGrooms = [
      ...groomRows,
      ...Array.from({ length: 10 }, () => Array(GROOM_SHEET_HEADERS.length).fill('')),
    ];
    const paddedFamily = [
      ...familyRows,
      ...Array.from({ length: 5 }, () => Array(FAMILY_SHEET_HEADERS.length).fill('')),
    ];

    try {
      // Option 1: Apps Script Webhook if configured
      if (config.appsScriptWebhookUrl?.trim()) {
        const res = await fetch(config.appsScriptWebhookUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'sync',
            grooms: groomRows,
            family: familyRows,
          }),
        });
        if (!res.ok) {
          throw new Error(`Webhook returned HTTP ${res.status}`);
        }
      } else {
        // Option 2: Direct gsheets CLI batch write (managed OAuth via ontheground007@gmail.com)
        const batchFile = path.join(os.tmpdir(), `biodata-sync-${Date.now()}.json`);
        const ops = [
          { op: 'write', range: "'Grooms Tracker'!A1", data: paddedGrooms },
          { op: 'write', range: "'Shweta & Suchita'!A1", data: paddedFamily },
        ];
        fs.writeFileSync(batchFile, JSON.stringify(ops), 'utf-8');
        try {
          await runGsheets(['mutate', 'batch', config.spreadsheetId, '-f', batchFile], config.account);
        } finally {
          try {
            fs.unlinkSync(batchFile);
          } catch {
            // ignore cleanup error
          }
        }
      }

      const now = new Date().toISOString();
      const updatedConfig = saveSyncConfig({
        lastSyncedAt: now,
        lastSyncStatus: 'ok',
        lastSyncError: null,
      });

      return {
        ok: true,
        groomsSynced: grooms.length,
        familySynced: family.length,
        config: updatedConfig,
      };
    } catch (err) {
      const msg = err?.stderr?.trim() || err?.message || 'Google Sheets sync failed';
      saveSyncConfig({
        lastSyncStatus: 'error',
        lastSyncError: msg.slice(0, 300),
      });
      throw new Error(msg);
    }
  })();

  try {
    return await syncInFlight;
  } finally {
    syncInFlight = null;
    if (pendingSyncQueued) {
      pendingSyncQueued = false;
      pushToGoogleSheets().catch(() => {});
    }
  }
}

export async function pullFromGoogleSheets() {
  const config = getSyncConfig();
  if (!config.spreadsheetId) {
    throw new Error('No Google Spreadsheet ID configured');
  }

  const { stdout } = await runGsheets(
    ['readonly', 'read', config.spreadsheetId, "'Grooms Tracker'!A1:X500", '--json'],
    config.account
  );

  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error('Could not parse Google Sheet response');
  }

  const rows = Array.isArray(parsed) ? parsed : parsed.values || parsed.rows || [];
  if (rows.length < 2) {
    return { ok: true, updatedCount: 0, records: readAll() };
  }

  const headers = rows[0].map((h) => String(h || '').trim().toLowerCase());
  const colIdx = (name) => headers.indexOf(name.toLowerCase());

  const idxId = colIdx('Record ID');
  const idxName = colIdx('Name');
  const idxFor = colIdx('For');
  const idxStatus = colIdx('Status');
  const idxLinkedIn = colIdx('LinkedIn');
  const idxFacebook = colIdx('Facebook');
  const idxInstagram = colIdx('Instagram');
  const idxGoogle = colIdx('Google / Web');
  const idxNotes = colIdx('Notes');

  const records = readAll();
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
      const sheetStatus = String(row[idxStatus] || '').trim();
      if (VALID_STATUSES.includes(sheetStatus) && sheetStatus !== match.status) {
        const prevStatus = match.status;
        match.status = sheetStatus;
        match.statusHistory = [
          {
            status: sheetStatus,
            at: now,
            note: `Updated from Google Sheet (${prevStatus} → ${sheetStatus})`,
          },
          ...(match.statusHistory || []),
        ];
        changed = true;
      }
    }

    if (idxFor >= 0) {
      const sheetFor = String(row[idxFor] || '').trim();
      if (VALID_FOR_PERSON.includes(sheetFor) && sheetFor !== match.forPerson) {
        match.forPerson = sheetFor;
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

    const socialMap = [
      ['linkedin', idxLinkedIn],
      ['facebook', idxFacebook],
      ['instagram', idxInstagram],
      ['google', idxGoogle],
    ];
    for (const [key, idx] of socialMap) {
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
    writeAll(records);
  }

  saveSyncConfig({
    lastSyncedAt: now,
    lastSyncStatus: 'ok',
    lastSyncError: null,
  });

  return { ok: true, updatedCount, records };
}

export function triggerAutoSyncIfEnabled() {
  const cfg = getSyncConfig();
  if (!cfg.autoSync || !cfg.spreadsheetId) return;
  pushToGoogleSheets().catch((err) => {
    console.warn('[Sheets Auto-Sync Warning]', err.message);
  });
}

export function getAppsScriptTemplate() {
  return `// Paste into Extensions -> Apps Script in your "Biodata Finder & Tracker" Google Sheet
// Click Deploy -> New deployment -> Web app -> Execute as: Me -> Who has access: Anyone
// Copy the Web App URL and paste it into Admin -> Drive Sync Settings!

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
