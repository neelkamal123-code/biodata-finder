import { GoogleGenAI } from '@google/genai';
import { calculateAge, parseBiodataText, splitBulkBiodatas } from './parser.js';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

const PARSE_SYSTEM_INSTRUCTION = `You are an expert Indian matrimonial biodata organizer and OCR parser.
Your job is to read ANY input — messy text, WhatsApp chat forwards with timestamps (e.g. "[6:21 pm, 16/12/2026] Neel:"), numbered lists, Hinglish/Hindi notes, AND/OR uploaded biodata screenshots, photos, or PDF pages — and cleanly arrange EVERY single piece of information into the exact structured placeholders below.

STRICT PLACEHOLDER RULES:
1. Never invent facts, and NEVER drop facts — every meaningful detail from the text and images/PDFs must be placed into its best matching structured field or into "moreInfo". Leave genuinely unknown fields as "".
2. "gender": Default to "Male" unless the input explicitly says Female / Girl / Bride.
3. "name": Candidate's clean full name (keep title like Dr. if present).
4. "dob": Clean DD/MM/YYYY format when possible (e.g. "01/03/1997"). Put birth place ONLY in "pob" and birth time ONLY in "tob".
5. "height": Standard format like 5'7" or 6'1".
6. "maritalStatus": e.g. "Single", "Never Married", "Unmarried" if mentioned.
7. "education": ALWAYS list the HIGHEST / MOST IMPORTANT degree FIRST so profile cards show it immediately, followed by schooling.
   - Example: "B.Tech (Mechanical), Amity University Gurgaon (Manesar); 12th & 10th: KV AFS Chennai"
   - Example: "B.Tech (ECE), NIT Kurukshetra (8 CGPA); 12th: 97% (Non-Medical); 10th: 10 CGPA; Plans for MBA"
8. "workExperience": Keep it CRISP and scannable (Role/Department, Company, Work City). Do NOT write long sentences like "Working in..." and DO NOT put salary/package here.
   - Example: "R&D, Boston Scientific (Gurugram)"
   - Example: "Team Lead, Texas Instruments (Bangalore)"
9. "salary": ALWAYS extract any salary / package / CTC / LPA into "salary" ONLY, formatted cleanly (e.g. "16 LPA", "25 LPA", "Good package (on call)"). Never leave salary buried inside "workExperience".
10. "father" & "mother": Translate casual Hinglish cleanly (e.g. "Aunty homemaker" -> mother: "Homemaker"). Always preserve military/defence/police/govt ranks and titles like "HFL", "Col.", "SI", "Prof.", "Dr.", "Retd.".
11. "sibling": Clear summary of all siblings including marital status & profession (e.g. "No siblings" or "2 married elder sisters — (1) MBA, Chief Manager, SBI Delhi; (2) M.Sc Physics DU, Sqn Ldr, IAF").
12. "gotrasToAvoid": Organize gotras neatly (e.g. "Father: Kajal; Mother: Sraw; Dadi: Panjeta" or "Chhikara, Dalal, Dhaiya").
13. "address": Combine native village, family residence, and candidate's current living city neatly (e.g. "Native: Village Chharpura, Kurukshetra (Family in Kurukshetra); Currently living in Noida").
14. "mobile": All phone numbers cleanly separated by commas.
15. "preference": Partner preferences if mentioned.
16. "moreInfo": Put all remaining details (land/property, flat/relocation plans, hobbies, blood group, spiritual path, extended family, referral notes) as clean English "Label: Detail" lines separated by "\\n".
17. "extractedRawText": If images or PDFs were provided, also include a clean plain-text transcript of the biodata text read from the media (otherwise "").
18. Strip all WhatsApp timestamps and sender names. If multiple distinct candidates are present, return one object per candidate in "biodatas".`;

const BIODATA_SCHEMA = {
  type: 'object',
  properties: {
    biodatas: {
      type: 'array',
      description: 'List of parsed candidate biodatas extracted from the text and/or uploaded images/PDFs.',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Candidate full name (with title like Dr. if present)' },
          gender: { type: 'string', description: 'Default "Male" unless explicitly Female' },
          dob: { type: 'string', description: 'Date of birth, preferably DD/MM/YYYY' },
          pob: { type: 'string', description: 'Place of birth' },
          tob: { type: 'string', description: 'Time of birth' },
          height: { type: 'string', description: 'Height e.g. 5\'7" or 6\'1"' },
          maritalStatus: { type: 'string', description: 'Marital status e.g. Single, Never Married' },
          education: { type: 'string', description: 'Highest degree first, followed by schooling' },
          workExperience: { type: 'string', description: 'Concise role, company, work city (no salary here)' },
          salary: { type: 'string', description: 'Salary / package / CTC only (e.g. 16 LPA)' },
          father: { type: 'string', description: 'Father name and occupation' },
          mother: { type: 'string', description: 'Mother name and occupation' },
          sibling: { type: 'string', description: 'Siblings details' },
          preference: { type: 'string', description: 'Partner preference if mentioned' },
          gotrasToAvoid: { type: 'string', description: 'Gotras (self/father/mother/dadi/nani or gotras to avoid)' },
          address: { type: 'string', description: 'Current, permanent, and/or native village address' },
          mobile: { type: 'string', description: 'Contact phone number(s)' },
          moreInfo: { type: 'string', description: 'Extra details as clean "Label: Detail" lines separated by newlines' },
          extractedRawText: { type: 'string', description: 'Plain-text transcript if extracted from uploaded image/PDF, else empty string' },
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
          'extractedRawText',
        ],
      },
    },
  },
  required: ['biodatas'],
};

const SUMMARY_SYSTEM_INSTRUCTION = `You are a thorough, respectful Indian family matrimonial advisor.
You will receive a candidate's complete biodata (structured fields, notes, and original raw text) PLUS any uploaded images for that candidate.

Your job is to write ONE clean, unified, chronological Overview summary in Markdown ("content") so a family member reading just this single section gets EVERY important fact, date, score, place, company, rank, and full form in one smooth read.

CRITICAL SOURCE-OF-TRUTH PRIORITY (MUST FOLLOW STRICTLY):
1. PRIORITY 1 (AUTHORITATIVE — ALWAYS WINS): "STRUCTURED BIODATA" fields (name, dob, pob, tob, height, maritalStatus, education, workExperience, salary, father, mother, sibling, gotrasToAvoid, preference, address, mobile, moreInfo, notes). The admin actively edits these fields with the latest verified updates and corrections.
2. PRIORITY 2 (ARCHIVE / SUPPLEMENT ONLY): "ORIGINAL RAW TEXT" and uploaded biodata/chat screenshots. These are older raw archives and may contain outdated or uncorrected facts.
3. STRICT CONFLICT RULE: Whenever ANY fact in "STRUCTURED BIODATA" (or "notes") differs from, updates, or contradicts "ORIGINAL RAW TEXT" or an uploaded image — such as an updated current living city (e.g., changed from Noida to Gurugram), updated family residence/distance (e.g., family lives 2 km from Kurukshetra), updated salary/company/role, or corrected personal/family details — ALWAYS use ONLY the latest edited value from "STRUCTURED BIODATA" / "notes" and COMPLETELY OMIT the outdated value from "ORIGINAL RAW TEXT" or images. Never write the old/superseded city or detail.
4. Use "ORIGINAL RAW TEXT" and uploaded biodata/chat screenshots ONLY to add non-conflicting extra details (such as passing years, CGPA/percentages, school names, or extra context) that are NOT contradicted by "STRUCTURED BIODATA".
5. Include EVERY detail written in "address", "moreInfo", and "notes" (unless "notes" contains purely internal app tracking tags like "For Shweta" or status words).

EXACT STRUCTURE & CHRONOLOGICAL ORDER:
1. Start with the heading: **About <Candidate Name>**
   Write in strict chronological order covering everything about the candidate:
   - Birth & personal details: Exact Date of Birth, Age, Time & Place of Birth (if given), Height, Marital Status, Blood Group (if given).
   - Schooling -> College/University -> Higher education plans: From 10th & 12th up to highest degree, including exact years/batches (e.g. 2013–2017), streams, CGPA/percentages, schools/universities, and future study plans (e.g. MBA).
   - Career & life: Past work experience (with durations if given) -> Current role/department, company, work city, exact salary/package (or "salary on call"), current living city, job-switch / flat-buying / relocation plans, hobbies, and lifestyle/spiritual notes.
2. Once everything about the candidate is complete, add a blank line and the heading: **Family Background**
   Cover ALL family details cleanly:
   - Father (full name, exact rank/post with full form, retired/late status)
   - Mother (full name, occupation/post with full form)
   - Every sibling (count, elder/younger, marital status, education, exact post/rank/company with full form, city)
   - Gotras (father/mother/dadi/nani or gotras to avoid)
   - Permanent / native village & address, land/property, extended family background, partner preferences, and contact numbers (if present).

INLINE FULL FORMS (NO SEPARATE ABBREVIATIONS BOX):
- Whenever ANY abbreviation, rank, degree, exam, or organization acronym appears (such as HFL, Sqn Ldr, IAF, SI, HC, KV, AFS, AWHO, NIT, IIT, DU, ECE, MECH, B.Tech, R&D, MNC, SBI, LPA, CGPA, NCR, PGT, JRF, SRF), write its FULL FORM clearly inline the first time it appears — e.g.:
  - "Bachelor of Technology in Mechanical Engineering (B.Tech Mech)"
  - "Research & Development (R&D)"
  - "Honorary Flight Lieutenant (HFL), Indian Air Force (IAF)"
  - "Squadron Leader (Sqn Ldr), Indian Air Force (IAF)"
  - "16 Lakhs Per Annum (LPA)"

CLICKABLE MARKDOWN LINKS RULES (STRICTLY GROUNDED):
- ONLY create clickable Markdown links [Display Text](https://...) for places, universities, schools, companies, ranks/posts, terms, or websites that are EXPLICITLY mentioned in the biodata text or uploaded biodata images. NEVER invent or add unmentioned places, colleges, or websites.
- If an explicit URL is written in the biodata/images, link directly to that URL.
- When an explicitly mentioned entity has NO raw URL written in the biodata, still make it helpful and clickable using reliable, non-breaking URLs:
  - Locations / Villages / Cities / Addresses -> Google Maps search link: https://www.google.com/maps/search/?api=1&query=<URL_ENCODED_PLACE>
    Example: [Village Chharpura, Kurukshetra](https://www.google.com/maps/search/?api=1&query=Village+Chharpura+Kurukshetra)
  - Universities / Schools / Companies / Organizations -> Google info/official search link: https://www.google.com/search?q=<URL_ENCODED_ENTITY>
    Example: [NIT Kurukshetra](https://www.google.com/search?q=NIT+Kurukshetra), [Boston Scientific Gurugram](https://www.google.com/search?q=Boston+Scientific+Gurugram)
  - Unfamiliar Ranks / Posts / Terms (so family can tap to understand what it means) -> Google info link: https://www.google.com/search?q=<URL_ENCODED_MEANING_QUERY>
    Example: [Honorary Flight Lieutenant (HFL)](https://www.google.com/search?q=Honorary+Flight+Lieutenant+Indian+Air+Force), [Squadron Leader (Sqn Ldr)](https://www.google.com/search?q=Squadron+Leader+Indian+Air+Force), [Radhaswami](https://www.google.com/search?q=Radha+Soami)
- Use '+' for spaces inside query URLs and keep links clean (no raw unencoded spaces in URLs).
- Do NOT link private people's names (candidate, father, mother) or everyday hobbies/words (like "Badminton" or "Reading"), and NEVER put links inside the two section headings ("**About <Candidate Name>**" and "**Family Background**").

HOW TO USE UPLOADED IMAGES:
- Carefully read any uploaded biodata screenshots, documents, or WhatsApp chat images and weave every factual detail, date, number, and place straight into the single summary above.
- Do NOT describe, elaborate on, or mention his personal portrait/casual photos at all, and do NOT add any "From Uploaded Images" heading.

STRICT RULES:
- Be 100% factual — never invent dates, salaries, or facts not present in the biodata or images, and never skip real dates, numbers, ranks, gotras, or key facts that ARE present.
- Do NOT mention internal app tracking tags like "For Shweta", "For Suchita", "For Both", "Status", or "Not Required".
- Keep formatting super readable on mobile: short crisp paragraphs or clean bullet lines ("• ") under **About <Name>** and **Family Background**.`;

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    content: {
      type: 'string',
      description:
        'Single unified chronological Markdown summary with **About <Name>** followed by **Family Background**, inline full forms, and grounded clickable Markdown links [label](https://...).',
    },
  },
  required: ['content'],
};

const PLACEHOLDER_VALUE_RE =
  /^(?:not\s*(?:specified|mentioned|available|known|given|provided|applicable|disclosed|shared)|unspecified|unknown|n\s*\/\s*a|na|none|nil|null|[-–—]+)\.?$/i;

function cleanStr(v) {
  if (typeof v !== 'string') return '';
  const trimmed = v.trim();
  if (!trimmed || PLACEHOLDER_VALUE_RE.test(trimmed)) return '';
  return trimmed;
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2] };
}

function toMediaContentBlock(item, resolution) {
  let mimeType = (item?.mimeType || '').toLowerCase();
  let base64 = item?.base64 || '';

  if ((!mimeType || !base64) && item?.dataUrl) {
    const parsed = parseDataUrl(item.dataUrl);
    if (!parsed) return null;
    mimeType = parsed.mimeType;
    base64 = parsed.base64;
  }

  if (!mimeType || !base64) return null;

  if (mimeType.startsWith('image/')) {
    const block = {
      type: 'image',
      data: base64,
      mime_type: mimeType,
    };
    if (typeof resolution === 'string' && resolution) {
      block.resolution = resolution;
    }
    return block;
  }
  if (
    mimeType === 'application/pdf' ||
    mimeType.includes('word') ||
    mimeType.includes('document') ||
    mimeType === 'text/plain'
  ) {
    return {
      type: 'document',
      data: base64,
      mime_type: mimeType,
    };
  }
  return null;
}

function normalizeDraft(item, fallbackRawText) {
  const dob = cleanStr(item?.dob);
  const extractedRaw = cleanStr(item?.extractedRawText);
  const finalRaw = (fallbackRawText || '').trim() || extractedRaw;

  return {
    name: cleanStr(item?.name),
    gender: cleanStr(item?.gender) || 'Male',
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
    rawText: finalRaw,
  };
}

export function isGeminiConfigured(explicitApiKey) {
  return Boolean(explicitApiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY);
}

async function runStructuredInteraction({ apiKey, model, systemInstruction, input, schema }) {
  const ai = new GoogleGenAI({ apiKey });
  const primaryModel = model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const modelsToTry =
    primaryModel === FALLBACK_MODEL ? [primaryModel] : [primaryModel, FALLBACK_MODEL];

  let lastErr = null;
  for (const m of modelsToTry) {
    try {
      const interaction = await ai.interactions.create({
        model: m,
        store: false,
        system_instruction: systemInstruction,
        input,
        generation_config: {
          thinking_level: 'minimal',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema,
        },
      });

      const text = interaction?.output_text;
      if (!text) {
        throw new Error('Gemini returned an empty response');
      }
      return { data: JSON.parse(text), model: m };
    } catch (err) {
      console.error(`[aiParser] Model ${m} failed:`, err?.status || '', err?.message || err);
      lastErr = err;
    }
  }

  throw lastErr || new Error('Gemini AI request failed');
}

export async function parseBiodatasWithGemini(rawText = '', options = {}) {
  const apiKey =
    options.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Netlify Environment Variables (or local .env) to enable AI Smart Parse.'
    );
  }

  const trimmedText = (rawText || '').trim();
  const attachments = Array.isArray(options.attachments) ? options.attachments : [];
  const mediaBlocks = attachments
    .map((item) => toMediaContentBlock(item, 'medium'))
    .filter(Boolean)
    .slice(0, 8);

  if (!trimmedText && mediaBlocks.length === 0) {
    throw new Error('Provide raw biodata text or upload at least one image/PDF.');
  }

  const promptParts = [];
  if (mediaBlocks.length > 0 && trimmedText) {
    promptParts.push({
      type: 'text',
      text: `Read BOTH the attached biodata image(s)/document(s) AND the raw text below, merge all facts cleanly without duplication, and output the structured JSON:\n\n${trimmedText}`,
    });
  } else if (mediaBlocks.length > 0) {
    promptParts.push({
      type: 'text',
      text: 'Carefully read ALL text and details from the attached biodata image(s)/PDF(s), arrange every single detail into the exact structured JSON placeholders, and include the full readable transcript in "extractedRawText".',
    });
  } else {
    promptParts.push({
      type: 'text',
      text: `Parse the following raw biodata text into the requested JSON structure:\n\n${trimmedText}`,
    });
  }

  const input = mediaBlocks.length > 0 ? [...promptParts, ...mediaBlocks] : promptParts[0].text;

  try {
    const { data, model } = await runStructuredInteraction({
      apiKey,
      model: options.model,
      systemInstruction: PARSE_SYSTEM_INSTRUCTION,
      input,
      schema: BIODATA_SCHEMA,
    });

    const list = Array.isArray(data?.biodatas) ? data.biodatas : [];
    if (list.length === 0) {
      throw new Error('Gemini could not extract any biodata entries from the input.');
    }

    const rawBlocks = trimmedText ? splitBulkBiodatas(trimmedText) : [];
    const drafts = list.map((item, idx) =>
      normalizeDraft(
        item,
        rawBlocks.length === list.length ? rawBlocks[idx] : trimmedText
      )
    );

    return {
      parsed: drafts,
      model,
      aiUsed: true,
      mediaCount: mediaBlocks.length,
    };
  } catch (err) {
    if (options.fallbackToRegex && trimmedText) {
      const blocks = splitBulkBiodatas(trimmedText);
      return {
        parsed: blocks.map((b) => parseBiodataText(b)),
        model: 'regex-fallback',
        aiUsed: false,
        aiError: err instanceof Error ? err.message : String(err),
      };
    }
    throw err;
  }
}

export async function generateCandidateSummaryWithGemini(record, mediaItems = [], options = {}) {
  const apiKey =
    options.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in Netlify Environment Variables to generate AI summaries.'
    );
  }

  const structuredProfile = {
    name: record.name || '',
    gender: record.gender || 'Male',
    dob: record.dob || '',
    age: record.age ?? null,
    pob: record.pob || '',
    tob: record.tob || '',
    height: record.height || '',
    maritalStatus: record.maritalStatus || '',
    education: record.education || '',
    workExperience: record.workExperience || '',
    salary: record.salary || '',
    father: record.father || '',
    mother: record.mother || '',
    sibling: record.sibling || '',
    gotrasToAvoid: record.gotrasToAvoid || '',
    preference: record.preference || '',
    address: record.address || '',
    mobile: record.mobile || '',
    moreInfo: record.moreInfo || '',
    notes: record.notes || '',
  };

  const mediaBlocks = (Array.isArray(mediaItems) ? mediaItems : [])
    .map((item) => toMediaContentBlock(item, 'medium'))
    .filter(Boolean)
    .slice(0, 8);

  const textPrompt = [
    'Write the single unified chronological Overview summary (with inline full forms and grounded clickable Markdown links) using the LATEST ADMIN-EDITED STRUCTURED BIODATA below as the primary authoritative source of truth' +
      (mediaBlocks.length > 0
        ? `, supplemented ONLY with non-conflicting extra details/dates visible inside the ${mediaBlocks.length} attached biodata/chat image(s) (ignore personal portrait photos).`
        : '.'),
    'IMPORTANT: If ANY detail in ORIGINAL RAW TEXT or attached images conflicts with STRUCTURED BIODATA (especially address, current living city, family residence, workExperience, salary, education, or notes), strictly use ONLY the updated value from STRUCTURED BIODATA and completely omit the outdated value.',
    '',
    '=== STRUCTURED BIODATA (LATEST EDITED SOURCE OF TRUTH — ALWAYS WINS) ===',
    JSON.stringify(structuredProfile, null, 2),
    record.rawText
      ? `\n=== ORIGINAL RAW TEXT (ARCHIVE ONLY — MAY BE OUTDATED; NEVER OVERRIDE STRUCTURED BIODATA ABOVE) ===\n${record.rawText}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');

  const input =
    mediaBlocks.length > 0
      ? [{ type: 'text', text: textPrompt }, ...mediaBlocks]
      : textPrompt;

  const { data, model } = await runStructuredInteraction({
    apiKey,
    model: options.model,
    systemInstruction: SUMMARY_SYSTEM_INSTRUCTION,
    input,
    schema: SUMMARY_SCHEMA,
  });

  return {
    summary: {
      content: cleanStr(data?.content),
      generatedAt: new Date().toISOString(),
      model,
    },
    imagesAnalyzed: mediaBlocks.length,
    model,
  };
}
