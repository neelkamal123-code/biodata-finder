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

Your job is to return a clean, mobile-friendly JSON object with:
1. "content": Unified Markdown with **About <Candidate Name>** followed by **Family Background**
2. "timeline": A detailed, chronological (OLDEST -> NEWEST) list of EVERY education degree/schooling, exam/certification, job/role, and clear gap — with exact dates (including month & year whenever present), exact durations, and parallel/overlap annotations
3. "timelineHighlights": 0 to 3 crisp at-a-glance highlight bullets noting any parallel/overlapping periods or gaps

The app automatically renders "timeline" + "timelineHighlights" directly BETWEEN **About <Candidate Name>** and **Family Background**, so do NOT duplicate the full chronological timeline inside "content".

CRITICAL SOURCE-OF-TRUTH PRIORITY (MUST FOLLOW STRICTLY):
1. PRIORITY 1 (AUTHORITATIVE — ALWAYS WINS): "STRUCTURED BIODATA" fields (name, dob, pob, tob, height, maritalStatus, education, workExperience, salary, father, mother, sibling, gotrasToAvoid, preference, address, mobile, moreInfo, notes). The admin actively edits these fields with the latest verified updates and corrections.
2. PRIORITY 2 (ARCHIVE / SUPPLEMENT ONLY): "ORIGINAL RAW TEXT" and uploaded biodata/chat/LinkedIn screenshots. These may contain older or uncorrected facts.
3. STRICT CONFLICT RULE: Whenever ANY fact in "STRUCTURED BIODATA" (or "notes") differs from, updates, or contradicts "ORIGINAL RAW TEXT" or an uploaded image — such as an updated current living city, updated family residence/distance, updated salary/company/role, or corrected personal/family details — ALWAYS use ONLY the latest edited value from "STRUCTURED BIODATA" / "notes" and COMPLETELY OMIT the outdated value from "ORIGINAL RAW TEXT" or images. Never write the old/superseded city or detail.
4. Use "ORIGINAL RAW TEXT" and uploaded biodata/chat/LinkedIn screenshots ONLY to add non-conflicting extra details (such as exact month-year job dates, durations, past roles, promotions, passing years, CGPA/percentages, school names, or extra context) that are NOT contradicted by "STRUCTURED BIODATA".
5. Include EVERY detail written in "address", "moreInfo", and "notes" (unless "notes" contains purely internal app tracking tags like "For Shweta" or status words).

EXACT STRUCTURE FOR "content":
1. Start with the heading: **About <Candidate Name>**
   Keep this crisp and scannable (2 to 4 short bullet points starting with "• ") without repeating the full chronological job/degree list that goes into "timeline":
   - Birth & personal details: Exact Date of Birth, Age, Time & Place of Birth (if given), Height, Marital Status, Blood Group (if given).
   - Current career & package snapshot: Current role/post, company, work city/remote mode, exact salary/package (or "salary on call"), and approximate total experience if clear from dates. Mention future study/job-switch/relocation/flat-buying plans if given.
   - Current residence city/locality, hobbies, and lifestyle/spiritual notes.
2. Add a blank line and the heading: **Family Background**
   Cover ALL family details cleanly as bullet points ("• "):
   - Father (full name, exact rank/post with full form, retired/late status)
   - Mother (full name, occupation/post with full form)
   - Every sibling (count, elder/younger, marital status, education, exact post/rank/company with full form, city)
   - Gotras (father/mother/dadi/nani or gotras to avoid)
   - Permanent / native village & address, land/property, extended family background, partner preferences, and contact numbers (if present).

EXACT STRUCTURE FOR "timeline" (STRICTLY OLDEST -> NEWEST):
- Extract EVERY education entry (10th, 12th, Bachelor's, Master's, Diploma, PhD), competitive/eligibility exam or certification (e.g., HTET, GATE, UGC NET, SSC, UPSC), and EVERY job/role/freelance/internship from the biodata AND uploaded images (especially LinkedIn/resume screenshots!).
- Sort strictly chronologically from OLDEST to NEWEST by start date.
- For each item, fill:
  - "category":
    * "education" -> schooling, degrees, diplomas, ongoing courses
    * "work" -> full-time jobs, roles, internships, freelance stints
    * "exam" -> qualified exams, certifications, eligibility tests (e.g., HTET, GATE, NET)
    * "gap" -> ONLY when there is a clear, verifiable unallocated gap of ~6+ months or 1+ year between consecutive dated milestones where NO education or job was active (e.g., Mid-2018 – Jul 2019 between B.Tech and first job). NEVER invent a gap if dates are too vague to confirm one.
  - "dateRange": ALWAYS preserve exact Month + Year whenever present in biodata or images (e.g., "Aug 2022 – Jul 2023", "Jul 2025 – Dec 2025", "Jan 2026 – Present", "2014 – 2018", "2021"). NEVER collapse "Jul 2025 – Dec 2025" into just "2025". Use "" only if no date is known at all.
  - "duration": Exact duration whenever start and end dates are known (e.g., "4 yrs", "2 yrs", "6 mos", "1 yr", "~1 yr"). Use "" for single-year exams/milestones (like HTET 2021) or unknown durations.
  - "title": Clear role, degree (with inline full form first time), exam name, or "Study / Career Gap". Keep plain text (no links in title).
  - "organization": School, college, university, exam body, or company name (with grounded clickable Markdown link when applicable). Empty string "" for gaps.
  - "location": Work city, college city, work mode (e.g., "Mumbai · Full-time", "Remote · Full-time", "Rohtak", "Distance / Open"), or "".
  - "details": Optional crisp note such as scores/CGPA ("8.4 CGPA", "97% Non-Medical"), promotions & total company tenure ("Promoted at PROGIST · 3 yrs 5 mos total at PROGIST"), "Currently enrolled", or key context. Empty string "" if none.
  - "parallelWith": Whenever an item's timeline GENUINELY OVERLAPS (by more than ~1 month) with another item in the list (e.g., pursuing M.A. Psychology 2021–2025 while working at CTG & PROGIST, qualifying HTET 2021 while working at CTG, or pursuing PGDCA 2025–2026 alongside PROGIST & Protectt.ai), write a short crisp label of what ran concurrently (e.g., "CTG & PROGIST jobs", "M.A. Psychology (IGNOU)", "PROGIST & Protectt.ai jobs"). Do NOT mark back-to-back sequential roles as parallel (e.g. ending Jun 2025 and starting Jul 2025 is sequential, NOT parallel). Use "" if nothing overlapped.
- If a candidate had multiple roles/promotions at the same company, list EACH role as its own separate entry in oldest -> newest order so every role's exact dates and duration are visible at a glance.

EXACT STRUCTURE FOR "timelineHighlights":
- Include 0 to 3 concise Markdown bullets summarizing notable patterns across the timeline:
  - If any items ran concurrently, add: "**Parallel / Overlapping:** <concise summary of which degrees/exams/jobs overlapped and when>"
  - If there is a clear verified gap, add: "**Gap:** <concise summary of gap duration and between which milestones>"
- If there are NO overlaps and NO verified gaps, return an empty array [].

INLINE FULL FORMS (NO SEPARATE ABBREVIATIONS BOX):
- Whenever ANY abbreviation, rank, degree, exam, or organization acronym appears (such as HFL, Sqn Ldr, IAF, SI, HC, KV, AFS, AWHO, NIT, IIT, DU, ECE, MECH, B.Tech, PGDCA, HTET, PGT, IGNOU, R&D, MNC, SBI, LPA, CGPA, NCR, JRF, SRF), write its FULL FORM clearly inline the first time it appears — e.g.:
  - "Bachelor of Technology (B.Tech) in Computer Science & Engineering"
  - "Honorary Flight Lieutenant (HFL), Indian Air Force (IAF)"
  - "25 Lakhs Per Annum (LPA)"

CLICKABLE MARKDOWN LINKS RULES (STRICT — NO REDUNDANT LINKS):
- NEVER put ANY link inside section headings ("**About <Candidate Name>**" and "**Family Background**") or inside "timeline[].title". Headings must ALWAYS be plain text like **About Parikshit** or **About Raman Tehlan** — NEVER **About [Parikshit](https://...)**.
- NEVER link private people's names (candidate, father, mother, siblings, relatives), gotras, caste/religion, times (e.g. "4:05 PM"), dates, ages, heights, phone numbers, blood groups, salaries/packages (e.g. "70 LPA", "25 LPA", "LPA"), common degrees/boards/acronyms (e.g. B.Tech, M.Tech, MBA, MBBS, B.Sc, M.Sc, M.A., PGDCA, CBSE, NCR, MNC, R&D), or generic phrases (e.g. "Central Government Job", "Homemaker", "Reading", "Business").
- ONLY create clickable Markdown links [Display Text](https://...) when genuinely helpful for an entity EXPLICITLY mentioned in the biodata or images:
  - Explicit URL written in the biodata/images -> link directly to that URL.
  - Specific Locations / Villages / Cities / Addresses -> Google Maps link: https://www.google.com/maps/search/?api=1&query=<URL_ENCODED_PLACE>
  - Specific Companies / Employers / Universities / Colleges / Schools / Specialized Govt Departments or Uncommon Ranks (e.g. Boston Scientific, NIT Kurukshetra, IMD, Honorary Flight Lieutenant) -> Google info link: https://www.google.com/search?q=<URL_ENCODED_ENTITY>
- Use '+' for spaces inside query URLs (no raw unencoded spaces in URLs). NEVER invent unmentioned places, colleges, or websites.

HOW TO USE UPLOADED IMAGES:
- Carefully read any uploaded biodata screenshots, LinkedIn/resume screenshots, documents, or WhatsApp chat images and weave every factual detail, exact month-year date, duration, score, and place straight into the summary and timeline above.
- Do NOT describe, elaborate on, or mention his personal portrait/casual photos at all, and do NOT add any "From Uploaded Images" heading.

STRICT RULES:
- Be 100% factual — never invent dates, salaries, gaps, or facts not present in the biodata or images, and never skip real dates, durations, ranks, gotras, or key facts that ARE present.
- Do NOT mention internal app tracking tags like "For Shweta", "For Suchita", "For Both", "Status", or "Not Required".`;

const TIMELINE_CATEGORY_ENUM = ['education', 'work', 'exam', 'gap'];

const SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    content: {
      type: 'string',
      description:
        'Unified Markdown summary containing **About <Name>** (crisp personal & current snapshot) followed by **Family Background**, with inline full forms and grounded clickable Markdown links [label](https://...).',
    },
    timeline: {
      type: 'array',
      description:
        'Chronological (oldest to newest) education, exam, work, and clear gap entries with exact dates, durations, and overlap notes.',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: TIMELINE_CATEGORY_ENUM },
          dateRange: {
            type: 'string',
            description: 'Exact date range preserving month & year when known, e.g. "Aug 2022 – Jul 2023" or "2014 – 2018"',
          },
          duration: {
            type: 'string',
            description: 'Exact duration e.g. "4 yrs", "2 yrs", "6 mos", "1 yr", or empty string if N/A',
          },
          title: {
            type: 'string',
            description: 'Degree/course, job role, exam name, or gap label (plain text, no links)',
          },
          organization: {
            type: 'string',
            description: 'University, school, company, or exam body (may include grounded Markdown link), or empty string',
          },
          location: {
            type: 'string',
            description: 'City, Remote, Full-time, Distance/Open, or empty string',
          },
          details: {
            type: 'string',
            description: 'Optional concise details like CGPA/%, promotion note, total tenure at company, or "Currently enrolled"',
          },
          parallelWith: {
            type: 'string',
            description: 'Short label of concurrent job/degree/exam if genuinely overlapping in time, else empty string',
          },
        },
        required: [
          'category',
          'dateRange',
          'duration',
          'title',
          'organization',
          'location',
          'details',
          'parallelWith',
        ],
      },
    },
    timelineHighlights: {
      type: 'array',
      description:
        '0 to 3 crisp summary bullets for Parallel/Overlapping periods and verified Gaps; empty array if none.',
      items: { type: 'string' },
    },
  },
  required: ['content', 'timeline', 'timelineHighlights'],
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
    'Prepare the structured Overview summary ("content") PLUS the oldest-to-newest "timeline" (preserving exact month-year dates, durations, promotions, gaps, and parallel/overlapping items) and "timelineHighlights", using the LATEST ADMIN-EDITED STRUCTURED BIODATA below as the primary authoritative source of truth' +
      (mediaBlocks.length > 0
        ? `, supplemented ONLY with non-conflicting extra details, past roles, exact month-year dates, and durations visible inside the ${mediaBlocks.length} attached biodata/LinkedIn/chat image(s) (ignore personal portrait photos).`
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

  const timeline = (Array.isArray(data?.timeline) ? data.timeline : [])
    .map((item) => {
      const rawCat = typeof item?.category === 'string' ? item.category.trim().toLowerCase() : 'work';
      const category = TIMELINE_CATEGORY_ENUM.includes(rawCat) ? rawCat : 'work';
      const dateRange = cleanStr(item?.dateRange);
      const duration = cleanStr(item?.duration);
      const title = cleanStr(item?.title);
      const organization = cleanStr(item?.organization);
      const location = cleanStr(item?.location);
      const details = cleanStr(item?.details);
      const parallelWith = cleanStr(item?.parallelWith);
      if (!title && !organization && !dateRange) return null;
      return {
        category,
        dateRange,
        ...(duration ? { duration } : {}),
        title: title || organization || (category === 'gap' ? 'Gap' : 'Milestone'),
        ...(organization ? { organization } : {}),
        ...(location ? { location } : {}),
        ...(details ? { details } : {}),
        ...(parallelWith ? { parallelWith } : {}),
      };
    })
    .filter(Boolean);

  const timelineHighlights = (Array.isArray(data?.timelineHighlights) ? data.timelineHighlights : [])
    .map((line) => cleanStr(line))
    .filter(Boolean);

  const rawSummary = {
    content: cleanStr(data?.content),
    ...(timeline.length > 0 ? { timeline } : {}),
    ...(timelineHighlights.length > 0 ? { timelineHighlights } : {}),
    generatedAt: new Date().toISOString(),
    model,
  };

  return {
    summary: sanitizeAiSummaryOutput(rawSummary, record),
    imagesAnalyzed: mediaBlocks.length,
    model,
  };
}

const GENERIC_GOOGLE_LINK_RE =
  /^(?:b\.?tech|m\.?tech|b\.?e\.?|m\.?e\.?|b\.?sc|m\.?sc|b\.?com|m\.?com|b\.?a\.?|m\.?a\.?|bba|mba|bca|mca|mbbs|md|ms|ph\.?d\.?|b\.?ed|m\.?ed|pgdca|ca|cs|llb|llm|10th|12th|schooling|graduation|post\s*graduation|diploma|bachelor\s+of\s+[\w\s.&()-]+|master\s+of\s+[\w\s.&()-]+|post\s+graduate\s+diploma[\w\s.&()-]*|cbse|icse|central\s+board\s+of\s+secondary\s+education[\w\s()]*|ncr|national\s+capital\s+region[\w\s()]*|mnc|multi[- ]?national\s+corporation[\w\s()]*|r\s*&\s*d|research\s+and\s+development|lpa|lakhs?\s+per\s+annum[\w\s()]*|ctc|central\s+government\s+job|state\s+government\s+job|government\s+job|private\s+job|homemaker|housewife|business|farming|agriculture|retired|single|never\s+married|unmarried|hindu|jat|vegetarian|non[- ]?vegetarian|teetotaller|software\s+engineer|full[- ]?time|remote)$/i;

const HONORIFIC_PERSON_RE =
  /^(?:mr\.?|mrs\.?|ms\.?|shri|smt\.?|late|capt\.?|col\.?|maj\.?|sub\.?|dr\.?)\s+[a-z][a-z.\s-]{1,40}$/i;

const TIME_SALARY_NUM_RE =
  /^(?:\d{1,2}[:.]\d{2}\s*(?:am|pm)?|\d+(?:\.\d+)?\s*(?:lpa|lakhs?(?:\s+per\s+annum)?|cr|crore|yrs?|years?|mos?|months?|ft|cm|kg)\b.*|\d+'\d+"?|₹[\d,.\s]+.*|\+?91[\d\s-]+|\d{10})$/i;

function extractRecordSkipTokens(record) {
  const skip = new Set();
  const addPhrase = (val) => {
    const s = String(val || '').trim();
    if (!s) return;
    const norm = s.toLowerCase().replace(/\s+/g, ' ');
    if (norm.length >= 2) skip.add(norm);
    // Strip honorific prefixes like "Mr.", "Dr.", "CA"
    const stripped = norm.replace(/^(?:mr|mrs|ms|shri|smt|late|dr|ca|er)\.?\s+/i, '').trim();
    if (stripped.length >= 2) skip.add(stripped);
  };

  // Candidate name
  addPhrase(record?.name);

  // Extract parent name portion before comma / parenthesis / dash / occupation
  for (const field of [record?.father, record?.mother]) {
    const raw = String(field || '')
      .trim()
      .replace(/^(?:father(?:'s)?|mother(?:'s)?|name)\s*[:=\-–—]+\s*/i, '');
    if (!raw) continue;
    const namePart = raw.split(/[,(\-–—|:;]/)[0]?.trim();
    if (namePart && namePart.split(/\s+/).length <= 5) {
      addPhrase(namePart);
    }
  }

  // Extract gotra words
  const gotraText = String(record?.gotrasToAvoid || '')
    .replace(/\b(?:self|father|mother|dadi|nani|grand\s*mother|grandmother|gotra|gotras|avoid|caste|hindu|jat|profile|lists|not|specified|and|or)\b/gi, ' ');
  for (const tok of gotraText.split(/[^a-zA-Z]+/)) {
    if (tok && tok.length >= 3) {
      skip.add(tok.toLowerCase());
    }
  }

  return skip;
}

function isRedundantGoogleSearchLink(label, url, skipTokens) {
  if (!/^https?:\/\/(?:www\.)?google\.com\/search\b/i.test(url)) return false;

  const cleanLabel = String(label || '').trim();
  const normLabel = cleanLabel.toLowerCase().replace(/\s+/g, ' ');
  const strippedLabel = normLabel.replace(/^(?:mr|mrs|ms|shri|smt|late|dr|ca|er)\.?\s+/i, '').trim();

  if (!normLabel) return true;
  if (skipTokens.has(normLabel) || skipTokens.has(strippedLabel)) return true;

  // Query explicitly searching for a gotra or salary
  if (/[?&]q=[^&]*(?:\bgotra\b|\bsalary\b|\blpa\b)/i.test(url)) return true;

  if (TIME_SALARY_NUM_RE.test(cleanLabel)) return true;
  if (GENERIC_GOOGLE_LINK_RE.test(cleanLabel)) return true;
  if (/\blpa\b|lakhs?\s+per\s+annum/i.test(cleanLabel)) return true;
  if (HONORIFIC_PERSON_RE.test(cleanLabel) && !/\b(?:hospital|clinic|college|school|university|institute)\b/i.test(cleanLabel)) {
    return true;
  }

  return false;
}

function stripAllMarkdownLinks(text) {
  if (typeof text !== 'string') return '';
  return text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1');
}

function sanitizeInlineLinks(text, skipTokens) {
  if (typeof text !== 'string' || !text) return '';
  return text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, (_full, label, rawUrl) => {
    const cleanUrl = String(rawUrl || '').trim().replace(/\s+/g, '+');
    if (isRedundantGoogleSearchLink(label, cleanUrl, skipTokens)) {
      return label;
    }
    return `[${label}](${cleanUrl})`;
  });
}

function sanitizeSummaryContentMarkdown(content, skipTokens) {
  if (typeof content !== 'string' || !content) return '';
  return content
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((rawLine) => {
      const trimmed = rawLine.trim();
      // Never allow ANY links inside markdown headings or standalone bold headings (**About ...**, **Family Background**)
      if (/^#{1,3}\s+/.test(trimmed) || /^\*\*[^*]+\*\*:?$/.test(trimmed)) {
        return stripAllMarkdownLinks(rawLine);
      }
      return sanitizeInlineLinks(rawLine, skipTokens);
    })
    .join('\n')
    .trim();
}

export function sanitizeAiSummaryOutput(summary, record) {
  if (!summary || typeof summary !== 'object') return summary;
  const skipTokens = extractRecordSkipTokens(record);

  const next = {
    ...summary,
    content: sanitizeSummaryContentMarkdown(summary.content || '', skipTokens),
  };

  if (Array.isArray(summary.timeline)) {
    next.timeline = summary.timeline.map((item) => ({
      ...item,
      title: stripAllMarkdownLinks(item.title || '').trim(),
      ...(item.organization ? { organization: sanitizeInlineLinks(item.organization, skipTokens) } : {}),
      ...(item.location ? { location: sanitizeInlineLinks(item.location, skipTokens) } : {}),
      ...(item.details ? { details: sanitizeInlineLinks(item.details, skipTokens) } : {}),
      ...(item.parallelWith ? { parallelWith: sanitizeInlineLinks(item.parallelWith, skipTokens) } : {}),
    }));
  }

  if (Array.isArray(summary.timelineHighlights)) {
    next.timelineHighlights = summary.timelineHighlights.map((h) =>
      sanitizeInlineLinks(h, skipTokens)
    );
  }

  return next;
}

/* ============================================================================
 * EXTERNAL SUMMARY / VERIFICATION REPORT PARSER (AI + DETERMINISTIC MARKDOWN)
 * ========================================================================== */

const EXTERNAL_SUMMARY_SYSTEM_INSTRUCTION = `You are an expert research organizer and matrimonial verification report structurer.
Your job is to take ANY external summary pasted by an admin — such as a government job verification report (SSC/UPSC/IMD/PSU/Defence results, pay matrix / 7th CPC salary breakdown, posting/transfer rules, DOB/ID verification checklist), a private company / LinkedIn background check, education/college verification, or general Markdown/plain-text research notes (plus any attached screenshots or PDFs) — and transform it into a clean, scannable Structured Report Card JSON.

STRICT RULES:
1. 100% FACTUAL — NEVER invent numbers, roll numbers, salaries, dates, claims, or URLs. Preserve EVERY meaningful fact, number, caveat, and URL present in the source input.
2. HERO SUMMARY CARD:
   - "title": Crisp report title (e.g., "Govt Job Verification Report", "Career & Background Summary", "External Research Summary").
   - "subjectName": Candidate name or subject if mentioned (else use the provided candidate name).
   - "subtitle": Concise role / post / organization / context line (e.g., "Scientific Assistant • IMD (Ministry of Earth Sciences)" or "Senior Software Engineer • Bengaluru").
   - "overview": 1–3 crisp sentences summarizing the overall finding / takeaway. Supports inline Markdown (**bold**).
   - "badges": 2 to 6 short, high-signal status pills for quick scanning! Choose tones accurately:
     * "green" -> Verified / confirmed / positive findings (e.g., "Official Result Found", "Degree Verified", "Permanent Post")
     * "amber" -> Pending / needs confirmation / partial match (e.g., "DOB/ID Match Pending", "Posting City Unconfirmed")
     * "blue" -> Key factual specs / pay level / rank / tier (e.g., "Pay Level 6", "Group B Non-Gazetted", "7th CPC")
     * "rose" -> Red flags / discrepancies / cautions (e.g., "Name Mismatch", "Contractual Role")
     * "indigo" -> Organization / category / highlight tags
     * "slate" -> Neutral metadata
3. CLAIM-BY-CLAIM SECTIONS ("sections"):
   - Group content logically into clean, mobile-friendly cards/accordions (e.g., "Official Record & Selection", "Salary & Pay Breakdown", "Posting, Location & Transfer Rules", "Verification Checklist", "Career & Company Background", "Key Notes & Open Questions").
   - Choose the best "kind" for each section: "record", "salary", "location", "checklist", "career", "education", "background", or "general".
   - Set "defaultOpen": true ONLY for the first 1–2 most important sections; set false for secondary/detailed sections if there are 3+ sections so mobile stays scannable.
   - Use the right structured component inside each section (do NOT dump everything into one raw paragraph):
     * "keyValues": Best for structured facts like Post, Department, Roll No., Category, Rank, Pay Level, Grade Pay, Service Type, Probation, Transfer Liability, Head Office, etc.
     * "table": ALWAYS use "table" for salary breakdowns, pay scale comparisons, allowance breakdowns (Basic Pay, DA, HRA, TA, Gross, NPS/Deductions, Net In-Hand), career timelines, or any tabular comparison! Keep cell values concise.
     * "checklist": ALWAYS use "checklist" for verification items, pending checks, documents to ask for, or audit claims with statuses ("verified", "pending", "warning", "info").
     * "bullets": Clean concise bullet points for rules, allowances, career growth, pros/cons, or explanations (supports **bold**).
     * "summary": Optional short intro or narrative context paragraph (supports **bold**).
     * "proofLinks": Attach section-relevant URLs directly to that section as clickable proof buttons.
4. CLICKABLE PROOF LINKS ("proofLinks"):
   - Extract EVERY real http/https URL from the pasted text (both Markdown links [Label](url) and raw URLs) into clean clickable proof buttons with clear human-readable labels (e.g., "View Official IMD Result PDF", "SSC Final Merit List", "7th CPC Pay Matrix").
   - Classify each link's "type" accurately: "pdf" (PDF files / result PDFs), "result" (merit lists / exam results), "official" (.gov.in / .nic.in / official portals), "profile" (LinkedIn / social / faculty profile), "map" (Google Maps / location), "news" (articles / press), "document" (gazette / rules / circular), or "link" (other).
   - Put the most important / primary links in top-level "proofLinks" AND place section-specific links in that section's "proofLinks". NEVER fabricate or guess URLs!
   - Do NOT repeat raw ugly URLs inside "summary", "bullets", or "keyValues" once extracted into "proofLinks".
5. Keep text crisp, structured, and easy to scan on a phone screen.`;

const BADGE_TONE_ENUM = ['green', 'amber', 'blue', 'rose', 'indigo', 'slate'];
const PROOF_LINK_TYPE_ENUM = ['pdf', 'official', 'result', 'news', 'profile', 'map', 'document', 'link'];
const SECTION_KIND_ENUM = ['record', 'salary', 'location', 'checklist', 'career', 'education', 'background', 'general'];
const CHECKLIST_STATUS_ENUM = ['verified', 'pending', 'warning', 'info'];

const PROOF_LINK_ITEM_SCHEMA = {
  type: 'object',
  properties: {
    label: { type: 'string', description: 'Clear human-friendly button label, e.g. View Official IMD Result PDF' },
    url: { type: 'string', description: 'Exact verbatim http:// or https:// URL from the source input' },
    type: { type: 'string', enum: PROOF_LINK_TYPE_ENUM },
    note: { type: 'string', description: 'Optional brief context note, or empty string' },
  },
  required: ['label', 'url', 'type', 'note'],
};

const EXTERNAL_SUMMARY_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Short report heading, e.g. Govt Job Verification Report' },
    subjectName: { type: 'string', description: 'Candidate or subject name' },
    subtitle: { type: 'string', description: 'Post, role, organization, or context subtitle' },
    overview: { type: 'string', description: '1-3 crisp sentences summarizing the key findings' },
    badges: {
      type: 'array',
      description: 'Quick status badge pills for the top hero summary card',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          tone: { type: 'string', enum: BADGE_TONE_ENUM },
        },
        required: ['label', 'tone'],
      },
    },
    proofLinks: {
      type: 'array',
      description: 'Top-level important proof/reference links extracted verbatim from input',
      items: PROOF_LINK_ITEM_SCHEMA,
    },
    sections: {
      type: 'array',
      description: 'Claim-by-claim audit cards / accordion sections',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', description: 'Short URL-safe slug id e.g. official-record' },
          title: { type: 'string', description: 'Section card title' },
          kind: { type: 'string', enum: SECTION_KIND_ENUM },
          badgeLabel: { type: 'string', description: 'Optional short section status pill text, or empty string' },
          badgeTone: { type: 'string', enum: BADGE_TONE_ENUM },
          summary: { type: 'string', description: 'Optional concise narrative paragraph in Markdown, or empty string' },
          keyValues: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                label: { type: 'string' },
                value: { type: 'string' },
                badge: { type: 'string' },
                tone: { type: 'string', enum: BADGE_TONE_ENUM },
              },
              required: ['label', 'value', 'badge', 'tone'],
            },
          },
          bullets: {
            type: 'array',
            items: { type: 'string' },
          },
          tableCaption: { type: 'string', description: 'Optional table title/caption or empty string' },
          tableHeaders: {
            type: 'array',
            items: { type: 'string' },
            description: 'Column headers if section contains tabular data, otherwise empty array',
          },
          tableRows: {
            type: 'array',
            items: {
              type: 'array',
              items: { type: 'string' },
            },
            description: 'Table rows matching tableHeaders length, otherwise empty array',
          },
          checklist: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                text: { type: 'string' },
                status: { type: 'string', enum: CHECKLIST_STATUS_ENUM },
                detail: { type: 'string' },
              },
              required: ['text', 'status', 'detail'],
            },
          },
          proofLinks: {
            type: 'array',
            items: PROOF_LINK_ITEM_SCHEMA,
          },
          defaultOpen: { type: 'boolean' },
        },
        required: [
          'id',
          'title',
          'kind',
          'badgeLabel',
          'badgeTone',
          'summary',
          'keyValues',
          'bullets',
          'tableCaption',
          'tableHeaders',
          'tableRows',
          'checklist',
          'proofLinks',
          'defaultOpen',
        ],
      },
    },
  },
  required: ['title', 'subjectName', 'subtitle', 'overview', 'badges', 'proofLinks', 'sections'],
};

function sanitizeHttpUrl(rawUrl) {
  const s = String(rawUrl || '').trim().replace(/[),.;]+$/, '');
  if (!s) return '';
  try {
    const parsed = new URL(s);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    // ignore invalid URLs
  }
  return '';
}

function inferProofLinkType(url, label = '') {
  const hay = `${url} ${label}`.toLowerCase();
  if (/\.pdf(?:$|[?#])|\bpdf\b/.test(hay)) return 'pdf';
  if (/result|merit|selection|shortlist|rank|scorecard/.test(hay)) return 'result';
  if (/maps\.google|goo\.gl\/maps|google\.com\/maps/.test(hay)) return 'map';
  if (/linkedin\.com|facebook\.com|instagram\.com|github\.com|scholar\.google|orcid/.test(hay)) return 'profile';
  if (/\.gov\.in|\.nic\.in|\.gov\/|official|ministry|commission|ssc\.|upsc\.|imd\./.test(hay)) return 'official';
  if (/gazette|rule|circular|notification|handbook|pay\s*matrix|cpc/.test(hay)) return 'document';
  if (/news|times|hindu|express|article|press|pib\.gov/.test(hay)) return 'news';
  return 'link';
}

function normalizeProofLinks(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const url = sanitizeHttpUrl(item?.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    let label = cleanStr(item?.label);
    if (!label) {
      try {
        const u = new URL(url);
        label = u.hostname.replace(/^www\./, '');
      } catch {
        label = 'View Link';
      }
    }
    const type = PROOF_LINK_TYPE_ENUM.includes(item?.type)
      ? item.type
      : inferProofLinkType(url, label);
    const note = cleanStr(item?.note);
    out.push({ label, url, type, ...(note ? { note } : {}) });
  }
  return out;
}

function slugifyId(str, idx) {
  const base = String(str || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `section-${idx + 1}`;
}

function normalizeExternalSummaryReport(raw, rawMarkdown, candidateName = '', meta = {}) {
  const title = cleanStr(raw?.title) || 'External Summary & Verification';
  const subjectName = cleanStr(raw?.subjectName) || cleanStr(candidateName) || '';
  const subtitle = cleanStr(raw?.subtitle);
  const overview = cleanStr(raw?.overview);

  const badges = Array.isArray(raw?.badges)
    ? raw.badges
        .map((b) => ({
          label: cleanStr(b?.label),
          tone: BADGE_TONE_ENUM.includes(b?.tone) ? b.tone : 'slate',
        }))
        .filter((b) => b.label)
        .slice(0, 8)
    : [];

  const sections = Array.isArray(raw?.sections)
    ? raw.sections
        .map((sec, idx) => {
          const secTitle = cleanStr(sec?.title) || `Section ${idx + 1}`;
          const kind = SECTION_KIND_ENUM.includes(sec?.kind) ? sec.kind : 'general';
          const badgeLabel = cleanStr(sec?.badgeLabel || sec?.badge?.label);
          const badgeTone = BADGE_TONE_ENUM.includes(sec?.badgeTone || sec?.badge?.tone)
            ? sec?.badgeTone || sec?.badge?.tone
            : 'slate';
          const summary = cleanStr(sec?.summary);

          const keyValues = Array.isArray(sec?.keyValues)
            ? sec.keyValues
                .map((kv) => {
                  const label = cleanStr(kv?.label);
                  const value = cleanStr(kv?.value);
                  const badge = cleanStr(kv?.badge);
                  const tone = BADGE_TONE_ENUM.includes(kv?.tone) ? kv.tone : 'slate';
                  if (!label || !value) return null;
                  return {
                    label,
                    value,
                    ...(badge ? { badge, tone } : {}),
                  };
                })
                .filter(Boolean)
            : [];

          const bullets = Array.isArray(sec?.bullets)
            ? sec.bullets.map((b) => cleanStr(b)).filter(Boolean)
            : [];

          const rawHeaders = Array.isArray(sec?.table?.headers)
            ? sec.table.headers
            : Array.isArray(sec?.tableHeaders)
            ? sec.tableHeaders
            : [];
          const headers = rawHeaders.map((h) => String(h ?? '').trim()).filter(Boolean);
          const rawRows = Array.isArray(sec?.table?.rows)
            ? sec.table.rows
            : Array.isArray(sec?.tableRows)
            ? sec.tableRows
            : [];
          let table = null;
          if (headers.length > 0 && rawRows.length > 0) {
            const rows = rawRows
              .filter((r) => Array.isArray(r))
              .map((r) => {
                const cells = headers.map((_, ci) => String(r[ci] ?? '').trim());
                return cells;
              })
              .filter((r) => r.some(Boolean));
            if (rows.length > 0) {
              const caption = cleanStr(sec?.table?.caption || sec?.tableCaption);
              table = {
                ...(caption ? { caption } : {}),
                headers,
                rows,
              };
            }
          }

          const checklist = Array.isArray(sec?.checklist)
            ? sec.checklist
                .map((c) => {
                  const text = cleanStr(c?.text);
                  if (!text) return null;
                  const status = CHECKLIST_STATUS_ENUM.includes(c?.status) ? c.status : 'info';
                  const detail = cleanStr(c?.detail);
                  return {
                    text,
                    status,
                    ...(detail ? { detail } : {}),
                  };
                })
                .filter(Boolean)
            : [];

          const secLinks = normalizeProofLinks(sec?.proofLinks);

          const hasContent =
            Boolean(summary) ||
            keyValues.length > 0 ||
            bullets.length > 0 ||
            Boolean(table) ||
            checklist.length > 0 ||
            secLinks.length > 0;
          if (!hasContent) return null;

          return {
            id: slugifyId(sec?.id || secTitle, idx),
            title: secTitle,
            kind,
            ...(badgeLabel ? { badge: { label: badgeLabel, tone: badgeTone } } : {}),
            ...(summary ? { summary } : {}),
            ...(keyValues.length > 0 ? { keyValues } : {}),
            ...(bullets.length > 0 ? { bullets } : {}),
            ...(table ? { table } : {}),
            ...(checklist.length > 0 ? { checklist } : {}),
            ...(secLinks.length > 0 ? { proofLinks: secLinks } : {}),
            defaultOpen: typeof sec?.defaultOpen === 'boolean' ? sec.defaultOpen : idx < 2,
          };
        })
        .filter(Boolean)
    : [];

  const proofLinks = normalizeProofLinks(raw?.proofLinks);

  return {
    title,
    ...(subjectName ? { subjectName } : {}),
    ...(subtitle ? { subtitle } : {}),
    ...(overview ? { overview } : {}),
    badges,
    sections,
    proofLinks,
    rawMarkdown: String(rawMarkdown || '').trim(),
    parsedWithAi: Boolean(meta.parsedWithAi),
    ...(meta.model ? { model: meta.model } : {}),
    updatedAt: new Date().toISOString(),
  };
}

function inferSectionKindFromTitle(title) {
  const t = String(title || '').toLowerCase();
  if (/check|pending|ask|todo|audit|action|question/.test(t)) return 'checklist';
  if (/salary|pay|ctc|package|compensation|allowance|hra|gross|net|in-hand/.test(t)) return 'salary';
  if (/record|official|result|merit|selection|order|verification|proof/.test(t)) return 'record';
  if (/location|posting|transfer|rule|cadre|office|city/.test(t)) return 'location';
  if (/career|job|work|company|experience|role|promotion/.test(t)) return 'career';
  if (/edu|college|degree|university|school|exam|qualification/.test(t)) return 'education';
  if (/family|background|property|social|online|profile/.test(t)) return 'background';
  return 'general';
}

function extractLinksFromText(text) {
  const found = [];
  const seen = new Set();
  // Markdown links [Label](https://...)
  const mdRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g;
  let m;
  while ((m = mdRe.exec(text)) !== null) {
    const url = sanitizeHttpUrl(m[2]);
    if (url && !seen.has(url)) {
      seen.add(url);
      found.push({ label: m[1].trim(), url, type: inferProofLinkType(url, m[1]) });
    }
  }
  // Bare URLs
  const stripped = text.replace(mdRe, '');
  const urlRe = /https?:\/\/[^\s<>)\]]+/g;
  while ((m = urlRe.exec(stripped)) !== null) {
    const url = sanitizeHttpUrl(m[0]);
    if (url && !seen.has(url)) {
      seen.add(url);
      let label = 'Reference Link';
      try {
        const u = new URL(url);
        const pathTail = u.pathname.split('/').filter(Boolean).pop() || '';
        label = pathTail && pathTail.length <= 42
          ? `${u.hostname.replace(/^www\./, '')} / ${decodeURIComponent(pathTail)}`
          : u.hostname.replace(/^www\./, '');
      } catch {}
      found.push({ label, url, type: inferProofLinkType(url, label) });
    }
  }
  return found;
}

function parseMarkdownTableBlock(lines) {
  if (lines.length < 2) return null;
  const splitRow = (line) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim());

  const headers = splitRow(lines[0]);
  const sepCells = splitRow(lines[1]);
  const isSep = sepCells.length > 0 && sepCells.every((c) => /^:?-{2,}:?$/.test(c));
  const dataLines = isSep ? lines.slice(2) : lines.slice(1);
  if (headers.length < 2 || dataLines.length === 0) return null;

  const rows = dataLines
    .map(splitRow)
    .map((cells) => headers.map((_, i) => cells[i] || ''))
    .filter((r) => r.some(Boolean));

  if (rows.length === 0) return null;
  return { headers, rows };
}

export function parseExternalSummaryFallback(rawText = '', candidateName = '') {
  const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const lines = normalized.split('\n');

  let title = 'External Summary & Verification';
  let subtitle = '';
  let overviewLines = [];
  const rawSections = [];
  let current = null;

  const pushCurrent = () => {
    if (current) {
      rawSections.push(current);
      current = null;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    const h1 = trimmed.match(/^#\s+(.+)$/);
    if (h1 && rawSections.length === 0 && !current) {
      title = h1[1].replace(/\*\*/g, '').trim();
      continue;
    }

    const hSub = trimmed.match(/^#{2,4}\s+(.+)$/);
    if (hSub) {
      pushCurrent();
      current = { title: hSub[1].replace(/\*\*/g, '').trim(), lines: [] };
      continue;
    }

    if (!current) {
      if (trimmed) overviewLines.push(line);
    } else {
      current.lines.push(line);
    }
  }
  pushCurrent();

  // If no markdown headings were present, create a single clean section
  if (rawSections.length === 0 && overviewLines.length > 0) {
    rawSections.push({ title: 'Summary Notes', lines: overviewLines });
    overviewLines = [];
  }

  const allProofLinks = extractLinksFromText(normalized);

  const sections = rawSections.map((sec, idx) => {
    const summaryParts = [];
    const keyValues = [];
    const bullets = [];
    const checklist = [];
    let table = null;
    const secText = sec.lines.join('\n');
    const secLinks = extractLinksFromText(secText);

    let i = 0;
    while (i < sec.lines.length) {
      const l = sec.lines[i].trim();
      if (!l) {
        i++;
        continue;
      }

      // Detect Markdown table block
      if (l.includes('|') && i + 1 < sec.lines.length && sec.lines[i + 1].trim().includes('|')) {
        const tblLines = [];
        while (i < sec.lines.length && sec.lines[i].trim().includes('|')) {
          tblLines.push(sec.lines[i]);
          i++;
        }
        const parsedTbl = parseMarkdownTableBlock(tblLines);
        if (parsedTbl && !table) {
          table = parsedTbl;
          continue;
        }
      }

      // Checklist item: - [x], - [ ], ✅, ⏳, ⚠️
      const cbMatch = l.match(/^(?:[-*•]\s*)?\[(x|X| )\]\s+(.+)$/);
      if (cbMatch) {
        checklist.push({
          text: cbMatch[2].trim(),
          status: cbMatch[1].toLowerCase() === 'x' ? 'verified' : 'pending',
        });
        i++;
        continue;
      }
      const emojiCheck = l.match(/^(?:[-*•]\s*)?(✅|✔|☑️|⏳|🟡|⚠️|❌|ℹ️)\s*(.+)$/);
      if (emojiCheck) {
        const icon = emojiCheck[1];
        const status =
          icon === '✅' || icon === '✔' || icon === '☑️'
            ? 'verified'
            : icon === '⚠️' || icon === '❌'
            ? 'warning'
            : icon === '⏳' || icon === '🟡'
            ? 'pending'
            : 'info';
        checklist.push({ text: emojiCheck[2].trim(), status });
        i++;
        continue;
      }

      // Bullet line
      const bulletMatch = l.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
      if (bulletMatch) {
        const body = bulletMatch[1].trim();
        const kvMatch =
          body.match(/^\*\*([^*:]{2,42})\*\*\s*[:–—-]\s*(.+)$/) ||
          body.match(/^\*\*([^*:]{2,42})\s*[:–—-]\*\*\s*(.+)$/);
        if (kvMatch && !/^https?:\/\//.test(kvMatch[2].trim())) {
          keyValues.push({ label: kvMatch[1].trim(), value: kvMatch[2].trim() });
        } else {
          bullets.push(body);
        }
        i++;
        continue;
      }

      // Plain key-value line like "**Post:** Scientific Assistant" or "**Post**: Scientific Assistant"
      const plainKv =
        l.match(/^\*\*([^*:]{2,42})\*\*\s*[:–—-]\s*(.+)$/) ||
        l.match(/^\*\*([^*:]{2,42})\s*[:–—-]\*\*\s*(.+)$/);
      if (plainKv && !/^https?:\/\//.test(plainKv[2].trim())) {
        keyValues.push({ label: plainKv[1].trim(), value: plainKv[2].trim() });
        i++;
        continue;
      }

      summaryParts.push(l);
      i++;
    }

    return {
      id: slugifyId(sec.title, idx),
      title: sec.title,
      kind: inferSectionKindFromTitle(sec.title),
      summary: summaryParts.join('\n'),
      keyValues,
      bullets,
      table,
      checklist,
      proofLinks: secLinks,
      defaultOpen: idx < 2,
    };
  });

  const overview = overviewLines.join('\n').trim();
  const badges = [];
  if (allProofLinks.length > 0) {
    badges.push({
      label: `${allProofLinks.length} Proof Link${allProofLinks.length === 1 ? '' : 's'}`,
      tone: 'blue',
    });
  }
  const verifiedCount = sections.reduce(
    (acc, s) => acc + (s.checklist || []).filter((c) => c.status === 'verified').length,
    0
  );
  const pendingCount = sections.reduce(
    (acc, s) => acc + (s.checklist || []).filter((c) => c.status === 'pending').length,
    0
  );
  if (verifiedCount > 0) badges.push({ label: `${verifiedCount} Verified`, tone: 'green' });
  if (pendingCount > 0) badges.push({ label: `${pendingCount} Pending`, tone: 'amber' });

  return normalizeExternalSummaryReport(
    {
      title,
      subjectName: candidateName,
      subtitle,
      overview,
      badges,
      proofLinks: allProofLinks.slice(0, 6),
      sections,
    },
    normalized,
    candidateName,
    { parsedWithAi: false, model: 'markdown-parser' }
  );
}

export async function parseExternalSummaryWithGemini(rawText = '', candidate = {}, options = {}) {
  const apiKey =
    options.apiKey || process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '';
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY in .env or Netlify Environment Variables, or use Quick Markdown Format.'
    );
  }

  const trimmedText = String(rawText || '').trim();
  const attachments = Array.isArray(options.attachments) ? options.attachments : [];
  const mediaBlocks = attachments
    .map((item) => toMediaContentBlock(item, 'medium'))
    .filter(Boolean)
    .slice(0, 6);

  if (!trimmedText && mediaBlocks.length === 0) {
    throw new Error('Paste external summary text or attach an image/PDF to parse.');
  }

  const contextHeader = candidate?.name
    ? `Candidate Context: Name="${candidate.name}"${candidate.workExperience ? `, Work="${candidate.workExperience}"` : ''}${candidate.education ? `, Education="${candidate.education}"` : ''}.`
    : '';

  const textPrompt = [
    contextHeader,
    'Transform the external summary / verification content below (and any attached documents/screenshots) into the Structured Report Card JSON.',
    'Keep ALL facts, numbers, pay levels, salary rows, verification checklist items, and verbatim URLs intact.',
    trimmedText ? `\n=== EXTERNAL SUMMARY INPUT ===\n${trimmedText}` : '',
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
    systemInstruction: EXTERNAL_SUMMARY_SYSTEM_INSTRUCTION,
    input,
    schema: EXTERNAL_SUMMARY_SCHEMA,
  });

  const report = normalizeExternalSummaryReport(
    data,
    trimmedText,
    candidate?.name || '',
    { parsedWithAi: true, model }
  );

  return {
    report,
    aiUsed: true,
    model,
  };
}
