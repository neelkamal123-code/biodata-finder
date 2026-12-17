import { GoogleGenAI } from '@google/genai';
import { calculateAge, parseBiodataText, splitBulkBiodatas } from './parser.js';

const DEFAULT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

const SYSTEM_INSTRUCTION = `You are an expert Indian matrimonial biodata parser.
Convert ANY messy text — WhatsApp forwards with timestamps (e.g. "[6:21 pm, 16/12/2026] Neel:"), numbered lists, hyphenated key-values, Hinglish/Hindi notes, or unstructured paragraphs — into clean, structured biodata JSON.

Rules:
1. Never invent facts. Leave unknown fields as empty strings "".
2. Strip WhatsApp timestamps and sender names.
3. Understand Hinglish naturally:
   - e.g. "mother ka sraw gotra", "Dadi ka panjeta gotra", "Father ka kajal" -> gotrasToAvoid: "Father: Kajal; Mother: Sraw; Dadi: Panjeta"
   - e.g. "Aunty homemaker" -> mother: "Homemaker"
   - e.g. "16L pckg" -> salary: "16 LPA"
   - e.g. "No siblings" -> sibling: "No siblings"
   - e.g. "Vill- chharpura(Kurukshetra)", "Family kurukshetra rehti hain", "noida rheta hain" -> combine clearly into address (e.g. "Native: Chharpura, Kurukshetra; Living in Noida")
4. Keep "education" concise and well-formatted (e.g. "10th: ...; 12th: ...; B.Tech ...").
5. Keep "workExperience" focused on role, company, and work location. Put salary/CTC/package in "salary".
6. Keep "sibling" clear and include sibling details like married status/profession.
7. Put all remaining useful info (land/property like "4 acres land", relocation/flat plans, hobbies, blood group, spiritual path like Radhaswami, family remarks, extended family notes) cleanly in "moreInfo", separated by newlines ("\\n").
8. Keep DOB in clean DD/MM/YYYY format when possible.
9. If the input contains multiple distinct candidates' biodatas, return one entry per candidate in the "biodatas" array; otherwise return a single-element array.`;

const BIODATA_SCHEMA = {
  type: 'object',
  properties: {
    biodatas: {
      type: 'array',
      description: 'List of parsed candidate biodatas extracted from the text.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Candidate full name (with title like Dr. if present)' },
          gender: { type: 'string', description: 'Male, Female, or empty string' },
          dob: { type: 'string', description: 'Date of birth, preferably DD/MM/YYYY' },
          pob: { type: 'string', description: 'Place of birth' },
          tob: { type: 'string', description: 'Time of birth' },
          height: { type: 'string', description: 'Height e.g. 5\'7" or 6\'1"' },
          maritalStatus: { type: 'string', description: 'Marital status e.g. Single, Never Married' },
          education: { type: 'string', description: 'Education qualifications summary' },
          workExperience: { type: 'string', description: 'Current job, company, designation, location' },
          salary: { type: 'string', description: 'Salary / package / CTC if mentioned' },
          father: { type: 'string', description: 'Father name and occupation' },
          mother: { type: 'string', description: 'Mother name and occupation' },
          sibling: { type: 'string', description: 'Siblings details' },
          preference: { type: 'string', description: 'Partner preference if mentioned' },
          gotrasToAvoid: { type: 'string', description: 'Gotras (self/father/mother/dadi/nani or gotras to avoid)' },
          address: { type: 'string', description: 'Current, permanent, and/or native village address' },
          mobile: { type: 'string', description: 'Contact phone number(s)' },
          moreInfo: { type: 'string', description: 'Extra details (land, hobbies, blood group, flat/relocation plans, family remarks) separated by newlines' },
        },
        required: [
          'name',
          'gender',
          'dob',
          'pob',
          'tob',
          'height',
          'maritalStatus',
          'education',
          'workExperience',
          'salary',
          'father',
          'mother',
          'sibling',
          'preference',
          'gotrasToAvoid',
          'address',
          'mobile',
          'moreInfo',
        ],
      },
    },
  },
  required: ['biodatas'],
};

function cleanStr(v) {
  if (typeof v !== 'string') return '';
  return v.trim();
}

function normalizeDraft(item, rawText) {
  const dob = cleanStr(item?.dob);
  return {
    name: cleanStr(item?.name),
    gender: cleanStr(item?.gender),
    dob,
    age: calculateAge(dob),
    pob: cleanStr(item?.pob),
    tob: cleanStr(item?.tob),
    height: cleanStr(item?.height),
    maritalStatus: cleanStr(item?.maritalStatus),
    education: cleanStr(item?.education),
    workExperience: cleanStr(item?.workExperience),
    salary: cleanStr(item?.salary),
    father: cleanStr(item?.father),
    mother: cleanStr(item?.mother),
    sibling: cleanStr(item?.sibling),
    preference: cleanStr(item?.preference),
    gotrasToAvoid: cleanStr(item?.gotrasToAvoid),
    address: cleanStr(item?.address),
    mobile: cleanStr(item?.mobile),
    moreInfo: cleanStr(item?.moreInfo),
    rawText: rawText.trim(),
  };
}

export function isGeminiConfigured(explicitApiKey) {
  return Boolean(explicitApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}

export async function parseBiodatasWithGemini(rawText, options = {}) {
  const apiKey =
    options.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Netlify Environment Variables (or local .env) to enable AI Smart Parse.'
    );
  }

  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = options.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const modelsToTry =
    primaryModel === FALLBACK_MODEL ? [primaryModel] : [primaryModel, FALLBACK_MODEL];

  let lastErr = null;
  for (const model of modelsToTry) {
    try {
      const interaction = await ai.interactions.create({
        model,
        store: false,
        system_instruction: SYSTEM_INSTRUCTION,
        input: `Parse the following raw biodata text into the requested JSON structure:\n\n${rawText.trim()}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: BIODATA_SCHEMA,
        },
      });

      const text = interaction?.output_text;
      if (!text) {
        throw new Error('Gemini returned an empty response');
      }

      const parsedJson = JSON.parse(text);
      const list = Array.isArray(parsedJson?.biodatas) ? parsedJson.biodatas : [];
      if (list.length === 0) {
        throw new Error('Gemini did not extract any biodata entries');
      }

      const rawBlocks = splitBulkBiodatas(rawText);
      const drafts = list.map((item, idx) =>
        normalizeDraft(item, rawBlocks.length === list.length ? rawBlocks[idx] : rawText)
      );

      return {
        parsed: drafts,
        model,
        aiUsed: true,
      };
    } catch (err) {
      lastErr = err;
    }
  }

  // Fallback gracefully only if caller opted into silent fallback, otherwise surface error
  if (options.fallbackToRegex) {
    const blocks = splitBulkBiodatas(rawText);
    return {
      parsed: blocks.map((b) => parseBiodataText(b)),
      model: 'regex-fallback',
      aiUsed: false,
      aiError: lastErr instanceof Error ? lastErr.message : String(lastErr),
    };
  }

  throw lastErr || new Error('Gemini AI parsing failed');
}
