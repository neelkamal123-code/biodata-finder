import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { calculateAge, parseBiodataText } from './parser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
const DATA_FILE = path.join(DATA_DIR, 'biodatas.json');

export const VALID_STATUSES = [
  'New',
  'Reviewed',
  'Contacted (Our Side)',
  'In Talks (Both Sides)',
  'Agreed',
  'Not Required',
];
export const VALID_FOR_PERSON = ['Both', 'Shweta', 'Suchita'];

export function normalizeStatus(status) {
  const s = String(status || '').trim();
  if (VALID_STATUSES.includes(s)) return s;
  if (s === 'Pending') return 'New';
  return 'New';
}

const SAMPLE_RAW_BIODATA = `1.Name:- Dr. Pulkit Phogat 
2.Gender:-  Male
3.D.O.B.:- 27/12/1994
4.P.O.B.:-  Rohtak 
5.T.O.B.:- 10.15 AM
6.Height :-   6'
7.Marital Status:- Unmarried 
8.Education:- MBBS, pursuing MD in Psychiatry 
9.Work Experience:- JR one year Safdarjung hospital New Delhi. Worked at Fortis hospital Mohali also.
10.Father:- Prof.(Dr.) Virender Singh Phogat, Govt College Principal (Retd.)
11.Mother:- Govt school Lecturer (Retd.)
12.Sibling:- Younger brother, Research Associate (Tokyo, Japan)
13.Preference:- MBBS/MD/Assistant Professor/School Lecturer/Bank Officer/Gazetted Officer 
14.Gotra's to avoid:- Phogat, Sangwan and Pilania 
15.:-Address:-  Sector 14,Dawarka, New Delhi  and Sector 13, HUDA, Bhiwani 
16.Mobile No. 9416350399,  8168013718`;

function ensureDataFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DATA_FILE)) {
    const parsed = parseBiodataText(SAMPLE_RAW_BIODATA);
    const now = new Date().toISOString();
    const initial = [
      buildRecord({
        ...parsed,
        status: 'Pending',
        notes: 'Sample biodata added automatically — click "Auto-Find Profiles" in the detail panel to search online.',
      }, now),
    ];
    writeAll(initial);
  }
}

export function buildRecord(input, timestamp = new Date().toISOString()) {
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

export function readAll() {
  ensureDataFile();
  const content = fs.readFileSync(DATA_FILE, 'utf-8');
  try {
    const parsed = JSON.parse(content);
    return Array.isArray(parsed)
      ? parsed.map((r) => ({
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
        }))
      : [];
  } catch {
    return [];
  }
}

export function writeAll(records) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DATA_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(records, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DATA_FILE);
}

export function getById(id) {
  return readAll().find((r) => r.id === id) || null;
}

export function createRecords(inputs) {
  const existing = readAll();
  const now = new Date().toISOString();
  const created = inputs.map((inp) => buildRecord(inp, now));
  writeAll([...created, ...existing]);
  return created;
}

export function updateRecord(id, patch) {
  const records = readAll();
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) return null;

  const current = records[idx];
  const now = new Date().toISOString();

  const nextStatus =
    patch.status && VALID_STATUSES.includes(patch.status) ? patch.status : current.status;
  const nextFor =
    patch.forPerson && VALID_FOR_PERSON.includes(patch.forPerson)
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
  writeAll(records);
  return updated;
}

export function reparseRecord(id) {
  const records = readAll();
  const idx = records.findIndex((r) => r.id === id);
  if (idx === -1) return null;
  const current = records[idx];
  if (!current.rawText) return current;
  const parsed = parseBiodataText(current.rawText);
  const now = new Date().toISOString();
  const updated = {
    ...current,
    ...parsed,
    id: current.id,
    status: current.status,
    notes: current.notes,
    profiles: current.profiles,
    discoveredCandidates: current.discoveredCandidates,
    lastSearchedAt: current.lastSearchedAt,
    createdAt: current.createdAt,
    statusHistory: current.statusHistory,
    updatedAt: now,
  };
  records[idx] = updated;
  writeAll(records);
  return updated;
}

export function reparseAllRecords() {
  const records = readAll();
  const now = new Date().toISOString();
  const updated = records.map((current) => {
    if (!current.rawText) return current;
    const parsed = parseBiodataText(current.rawText);
    return {
      ...current,
      ...parsed,
      id: current.id,
      status: current.status,
      notes: current.notes,
      profiles: current.profiles,
      discoveredCandidates: current.discoveredCandidates,
      lastSearchedAt: current.lastSearchedAt,
      createdAt: current.createdAt,
      statusHistory: current.statusHistory,
      updatedAt: now,
    };
  });
  writeAll(updated);
  return updated;
}

export function deleteRecord(id) {
  const records = readAll();
  const filtered = records.filter((r) => r.id !== id);
  if (filtered.length === records.length) return false;
  writeAll(filtered);
  return true;
}

export function getSummary(records) {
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

function escapeCsvCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCsv(records) {
  const headers = [
    'Name',
    'Status',
    'Gender',
    'DOB',
    'Age',
    'Height',
    'Marital Status',
    'Education',
    'Work Experience',
    'Salary',
    'Address',
    'Mobile',
    'Father',
    'Mother',
    'Sibling',
    'Preference',
    'Gotras To Avoid',
    'More Info',
    'LinkedIn',
    'Facebook',
    'Instagram',
    'Google/Other',
    'Notes',
    'Updated At',
  ];

  const rows = records.map((r) => [
    r.name,
    r.status,
    r.gender,
    r.dob,
    r.age ?? '',
    r.height,
    r.maritalStatus,
    r.education,
    r.workExperience,
    r.salary || '',
    r.address,
    r.mobile,
    r.father,
    r.mother,
    r.sibling,
    r.preference,
    r.gotrasToAvoid,
    r.moreInfo || '',
    r.profiles?.linkedin || '',
    r.profiles?.facebook || '',
    r.profiles?.instagram || '',
    r.profiles?.google || '',
    r.notes || '',
    r.updatedAt || '',
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}
