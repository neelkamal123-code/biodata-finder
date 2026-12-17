import { GoogleGenAI } from '@google/genai';
import { calculateAge, parseBiodataText, splitBulkBiodatas } from './parser.js';

const DEFAULT_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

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

const SUMMARY_SYSTEM_INSTRUCTION = `You are a thorough, respectful Indian family matrimonial advisor and analyst.
You will receive a candidate's complete biodata (all structured fields, original raw text, and notes) PLUS ALL uploaded images/documents for that candidate (which may include biodata screenshots, additional pages, certificates, or personal photos).

Your goal: Someone reading ONLY this AI Summary section should get ALMOST EVERY IMPORTANT FACT, DATE, NUMBER, AND DETAIL from both the biodata text AND all uploaded images — neatly organized in order with zero missing key facts!

Organize strictly into these sections:

1. "overview": Complete, well-structured introduction covering ALL core facts: Full Name, Date of Birth (exact date) & Age, Birth Time & Place (if given), Height, Marital Status, Blood Group (if given), Highest Qualification & College, Current Role/Company/Location & Salary/Package, Current Residence vs Native Place, and overall Family Background.
2. "educationSummary": Complete ordered breakdown of EVERY educational qualification from highest degree down to 10th — ALWAYS include exact years/batches (e.g. "2013–2017"), schools/colleges/universities, streams/branches, CGPA/percentages, exam qualifications, and future study plans (e.g. MBA). Merge any education info read from uploaded images too.
3. "experienceSummary": Complete ordered career & work summary — include exact job title/designation, department, company name & type (MNC, US-based, Govt, Defence, etc.), work city, exact salary/package (or "salary on call"), ALL past work experiences with durations/years if mentioned, likely job switches, and future relocation or flat/home-buying plans.
4. "familySummary": Comprehensive, cleanly structured family & lifestyle summary covering EVERY detail present:
   - Father (full name, exact rank/post, department, retired/late status)
   - Mother (full name, exact occupation/homemaker)
   - EVERY sibling (count, elder/younger, marital status, education, exact post/company/rank, city)
   - Gotras (self/father/mother/dadi/nani or gotras to avoid)
   - Permanent/Native address (village, sector, city) & where the family vs candidate currently lives
   - Land/property, extended family background, hobbies, spiritual path (e.g. Radhaswami), partner preferences, and contact numbers (if present).
5. "imageObservations": Carefully inspect ALL uploaded images.
   - If any image contains biodata text, screenshots, WhatsApp messages, or documents, extract EVERY factual detail, date, number, or extra info visible in them (especially anything not already in the text fields).
   - If the uploaded images are personal photos of the candidate, give a brief, polite factual note (e.g. "7 personal photos attached showing formal and casual settings; no additional biodata text in the images").
   - If no images were provided, return "".
6. "abbreviations": Identify and decode EVERY abbreviation, rank, post, exam, degree, or organization acronym found ANYWHERE in the biodata text OR uploaded images (e.g. HFL, Sqn Ldr, IAF, SI, HC, KV, AFS, AWHO, R&D, MNC, SBI, PSU, LPA, CTC, NCR, B.Tech, M.Tech, ECE, MECH, NIT, IIT, DU, CGPA, MBA, MBBS, MD, PGT, TGT, NET, JRF, SRF).
   - For each item provide:
     - "short": exact abbreviation as used
     - "fullForm": clear expanded full form
     - "context": 1 concise plain-English explanation of what this rank/post/degree means in this candidate's profile.

RULES:
- Be 100% factual — never invent dates, salaries, or details not present in the biodata or images, and NEVER omit real dates, numbers, ranks, gotras, or key facts that ARE present.
- Use clean bullet lines (with "• ") inside Education, Experience, and Family sections when there are multiple details so parents can scan effortlessly on mobile!
- Keep language warm, respectful, and crystal clear for Indian parents and family elders.
- Do NOT mention internal app tracking tags like "For Shweta", "For Suchita", "For Both", "Status", or "Not Required" in the summary.`;

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    overview: {
      type: 'string',
      description: '2-3 sentence overall introduction of the candidate.',
    },
    educationSummary: {
      type: 'string',
      description: 'Ordered summary of all education, colleges, scores, and study plans.',
    },
    experienceSummary: {
      type: 'string',
      description: 'Ordered summary of job, company, salary, experience, and relocation plans.',
    },
    familySummary: {
      type: 'string',
      description: 'Ordered summary of parents, siblings, gotras, residence, land, and lifestyle.',
    },
    imageObservations: {
      type: 'string',
      description: 'Factual details read from uploaded biodata images/photos, or empty string if none.',
    },
    abbreviations: {
      type: 'array',
      description: 'Decoded abbreviations, posts, ranks, degrees, and acronyms found in the profile.',
      items: {
        type: 'object',
        properties: {
          short: { type: 'string', description: 'Short form / abbreviation e.g. HFL, Sqn Ldr, R&D' },
          fullForm: { type: 'string', description: 'Expanded full form' },
          context: { type: 'string', description: 'Short plain-English explanation of what it means for this profile' },
        },
        required: ['short', 'fullForm', 'context'],
      },
    },
  },
  required: [
    'overview',
    'educationSummary',
    'experienceSummary',
    'familySummary',
    'imageObservations',
    'abbreviations',
  ],
};

function cleanStr(v) {
  if (typeof v !== 'string') return '';
  return v.trim();
}

function parseDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1].toLowerCase(), base64: match[2] };
}

function toMediaContentBlock(item) {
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
    return {
      type: 'image',
      data: base64,
      mime_type: mimeType,
    };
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
  const mediaBlocks = attachments.map(toMediaContentBlock).filter(Boolean).slice(0, 8);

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
    .map(toMediaContentBlock)
    .filter(Boolean)
    .slice(0, 8);

  const textPrompt = [
    'Prepare an ordered, family-friendly candidate summary and complete abbreviation/post decoder from the full biodata below' +
      (mediaBlocks.length > 0
        ? ` AND the ${mediaBlocks.length} attached candidate image(s). Carefully read any text visible inside any biodata screenshots or images!`
        : '.'),
    '',
    '=== STRUCTURED BIODATA ===',
    JSON.stringify(structuredProfile, null, 2),
    record.rawText ? `\n=== ORIGINAL RAW TEXT ===\n${record.rawText}` : '',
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

  const abbreviations = Array.isArray(data?.abbreviations)
    ? data.abbreviations
        .map((a) => ({
          short: cleanStr(a?.short),
          fullForm: cleanStr(a?.fullForm),
          context: cleanStr(a?.context),
        }))
        .filter((a) => a.short && a.fullForm)
    : [];

  return {
    summary: {
      overview: cleanStr(data?.overview),
      educationSummary: cleanStr(data?.educationSummary),
      experienceSummary: cleanStr(data?.experienceSummary),
      familySummary: cleanStr(data?.familySummary),
      imageObservations: cleanStr(data?.imageObservations),
      abbreviations,
      generatedAt: new Date().toISOString(),
      model,
    },
    imagesAnalyzed: mediaBlocks.length,
    model,
  };
}
