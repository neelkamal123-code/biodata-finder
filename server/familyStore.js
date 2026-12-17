import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { calculateAge } from './parser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
const FAMILY_FILE = path.join(DATA_DIR, 'family-biodatas.json');

const INITIAL_FAMILY_BIODATAS = [
  {
    id: 'shweta',
    title: 'Biodata of Shweta Punia',
    name: 'Shweta Punia',
    tagline: 'Ph.D. Scholar (Plant Physiology) • NET | JRF | SRF | CTET',
    dob: '17/03/1995',
    pob: 'Jind (Haryana)',
    tob: '',
    height: "5'3\"",
    maritalStatus: 'Never Married',
    educationItems: [
      { label: 'Schooling', value: 'Army Public School' },
      { label: 'Graduation', value: 'B.Sc (Botany Hons), Maitreyi College, Delhi University' },
      { label: 'Post Graduation', value: 'M.Sc (Botany), Kurukshetra University' },
      { label: 'B.Ed', value: 'CRSU University, Jind' },
      { label: 'Ph.D', value: 'Plant Physiology, Kurukshetra University (2021 - Present)' },
    ],
    qualifications: 'NET | JRF | SRF | CTET',
    careerItems: [
      { label: 'Senior Research Fellowship', value: '₹ 45K' },
    ],
    father:
      'Kuldeep Singh (Retd from Army as Hony Sub Major) and thereafter served in Army Welfare Education Society, Delhi Cantt',
    mother: 'Suman (Homemaker)',
    siblingItems: [
      {
        label: 'Younger Sister',
        value:
          'M.Sc (Zoology Hons), Hansraj College, Delhi University — Senior Faculty at Aakash Educational Services Limited',
      },
      {
        label: 'Younger Brother',
        value: 'B.Tech (IT), Software Engineer at Deloitte',
      },
    ],
    gotras: 'Punia | Kaliramana | Lohan',
    hobbies: 'Reading, Swimming',
    preferences:
      'Asst Prof | Prof | PGT | IITians | CS (SW Engineer) or similar jobs in Govt/Pvt Sector/MNCs',
    address: 'Sector-95, AWHO Society, Gurugram',
    nativePlace: 'Village - Kuchrana Kalan, Jind (Haryana)',
    contact: '9958868413 | 8447316449 (Father)',
    moreInfo: '',
  },
  {
    id: 'suchita',
    title: 'Biodata of Suchita',
    name: 'Suchita',
    tagline: 'Senior Faculty at Aakash Educational Services • NET Qualified',
    dob: '07/09/1997',
    pob: 'Jind (Haryana)',
    tob: '',
    height: "5'2\"",
    maritalStatus: 'Never Married',
    educationItems: [
      { label: 'Schooling', value: 'Army Public School' },
      { label: 'Graduation', value: 'B.Sc (Lifesciences), Sri Venkateswara College, Delhi University' },
      { label: 'Post Graduation', value: 'M.Sc (Zoology Hons), Hansraj College, Delhi University' },
      { label: 'B.Ed', value: 'Pursuing' },
    ],
    qualifications: 'NET Qualified',
    careerItems: [
      { label: 'Role', value: 'Lecturer | Educator | Senior Faculty at Aakash Educational Services Limited' },
      { label: 'Package', value: '₹12 LPA' },
      { label: 'Choices', value: 'Open for teaching in Govt/Pvt Schools, Colleges & Institutes' },
    ],
    father:
      'Kuldeep Singh (Retd from Army as Hony Sub Major) and thereafter served in Army Welfare Education Society, Delhi Cantt',
    mother: 'Suman (Homemaker)',
    siblingItems: [
      {
        label: 'Elder Sister',
        value: 'NET | JRF | SRF Qualified | Pursuing Ph.D (Doctorate)',
      },
      {
        label: 'Younger Brother',
        value: 'B.Tech (IT), Software Engineer at Deloitte, preparing for AFCAT & CDS',
      },
    ],
    gotras: 'Punia | Kaliramana | Lohan',
    hobbies: 'Playing Basketball & Badminton, Writing, Crafting',
    preferences:
      'IITians | CS (SW Engineer) or similar jobs in Govt/Pvt Sector/MNCs Or Asst Prof | PGT | TGT',
    address: 'Sector-95, AWHO Society, Gurugram',
    nativePlace: 'Village - Kuchrana Kalan, Jind (Haryana)',
    contact: '9958868413 | 8447316449 (Father)',
    moreInfo: '',
  },
];

function hydrate(item) {
  return {
    ...item,
    age: calculateAge(item.dob),
    photos: Array.isArray(item.photos) ? item.photos : [],
    updatedAt: item.updatedAt || new Date().toISOString(),
  };
}

function ensureFamilyFile() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(FAMILY_FILE)) {
    const now = new Date().toISOString();
    const seeded = INITIAL_FAMILY_BIODATAS.map((item) => ({
      ...item,
      age: calculateAge(item.dob),
      updatedAt: now,
    }));
    writeFamilyAll(seeded);
  }
}

export function readFamilyAll() {
  ensureFamilyFile();
  try {
    const raw = fs.readFileSync(FAMILY_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(hydrate) : [];
  } catch {
    return INITIAL_FAMILY_BIODATAS.map(hydrate);
  }
}

export function writeFamilyAll(list) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmp = `${FAMILY_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(list, null, 2), 'utf-8');
  fs.renameSync(tmp, FAMILY_FILE);
}

export function updateFamilyBiodata(id, patch) {
  const list = readFamilyAll();
  const idx = list.findIndex((item) => item.id === id);
  if (idx === -1) return null;
  const current = list[idx];
  const nextDob = patch.dob !== undefined ? patch.dob : current.dob;
  const updated = {
    ...current,
    ...patch,
    id: current.id,
    dob: nextDob,
    age: calculateAge(nextDob),
    updatedAt: new Date().toISOString(),
  };
  list[idx] = updated;
  writeFamilyAll(list);
  return updated;
}
