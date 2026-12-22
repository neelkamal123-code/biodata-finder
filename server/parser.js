const HONORIFICS_REGEX =
  /^(dr\.?|prof\.?|er\.?|ca\.?|adv\.?|mr\.?|ms\.?|mrs\.?|miss\.?|shri\.?|smt\.?|capt\.?|maj\.?|col\.?)\s+/i;

const SECTION_HEADER_REGEX =
  /^(?:bio[\s\-]*data(?:\s*of\s+.+)?|marriage\s*bio[\s\-]*data|personal\s*(?:details?|info(?:rmation)?|profile)|family\s*(?:details?|background|info(?:rmation)?)|contact\s*details?|education(?:al)?\s*(?:&|and)?\s*(?:professional\s*)?details?|professional\s*details?|career\s*details?|partner\s*preferences?|about\s*(?:me|him|her|boy|girl|family))$/i;

// Rules matched against the isolated LABEL (after splitting on :=, :-, : =, =, :, ->, =>, etc.)
// Ordered by specificity so compound labels like "Father Contact No" or "Mother's Gotra"
// always beat broad single words like "Father" or "Mother".
const LABEL_RULES = [
  // 1. Contact / Mobile / Phone (BEFORE father/mother)
  {
    key: 'mobile',
    regex:
      /^(?:(father|mother|parents?|family|home|self|personal|alternate|alt|brother|sister)(?:'?s)?\s+)?(?:contact|mobile|mob\.?|phone|ph\.?|whatsapp|wa|call|tel\.?)(?:\s*(?:no\.?|number|num|details?))?$/i,
    tagGroup: 1,
  },
  // 2. Gotra (BEFORE father/mother so "Mother's Gotra", "Dadi Gotra" route to Gotras)
  {
    key: 'gotrasToAvoid',
    regex:
      /^(?:(self|father|mother|dadi|nani|paternal|maternal)(?:'?s)?\s+)?(?:gotra(?:'?s)?|gothra(?:'?s)?)(?:\s*(?:to\s*avoid|excluded|details?))?$|^sub\s*caste$|^subcaste$/i,
    tagGroup: 1,
  },
  // 3. Address variants
  {
    key: 'address',
    regex:
      /^(?:(present|current|permanent|residential|home|correspondence|temporary|living)\s+)?(?:address|add\.?|residence)$/i,
    tagGroup: 1,
  },
  {
    key: 'address',
    regex:
      /^(native(?:\s*(?:place|village|town|address|add\.?))?|vill\.?|village|hometown|home\s*town|originally\s*from|belongs?\s*to|residing\s*(?:at|in)|living\s*(?:at|in)|city|location)$/i,
    tagGroup: 1,
  },
  // 4. Name
  {
    key: 'name',
    regex: /^(?:(?:full|candidate(?:'?s)?|boy(?:'?s)?|girl(?:'?s)?)\s+)?name$/i,
  },
  // 5. Gender
  { key: 'gender', regex: /^(?:gender|sex)$/i },
  // 6. DOB / POB / TOB
  {
    key: 'dob',
    regex: /^(?:d\.?\s*o\.?\s*b\.?|date\.?\s*o\.?\s*b\.?|date\s*of\s*birth|birth\s*date|born\s*on)$/i,
  },
  {
    key: 'pob',
    regex: /^(?:p\.?\s*o\.?\s*b\.?|place\.?\s*o\.?\s*b\.?|place\s*of\s*birth|birth\s*place)$/i,
  },
  {
    key: 'tob',
    regex: /^(?:t\.?\s*o\.?\s*b\.?|time\.?\s*o\.?\s*b\.?|time\s*of\s*birth|birth\s*time)$/i,
  },
  // 7. Height & Marital Status
  { key: 'height', regex: /^(?:height|ht\.?)$/i },
  {
    key: 'maritalStatus',
    regex: /^(?:marital\s*status|marriage\s*status|status)$/i,
  },
  // 8. Family Income -> More Info (BEFORE personal salary)
  {
    key: 'moreInfo',
    regex: /^family\s*(?:income|earning|package)$/i,
    keepLabel: true,
  },
  // 9. Salary / Package / Income (handles "Salary/Income", "Salary Package", "Pakage", "CTC", etc.)
  {
    key: 'salary',
    regex:
      /^(?:sal(?:a|e)ry|pac?k(?:a|e)ge|ctc|annual\s*income|income|earning|pay(?:\s*scale)?)(?:[\s\/,&]+(?:sal(?:a|e)ry|pac?k(?:a|e)ge|ctc|income|annual\s*income|earning))*$/i,
  },
  // 10. Education
  {
    key: 'education',
    regex:
      /^(?:education(?:al)?(?:\s*qualifications?)?|highest\s*qualification|qualifications?|degree|studies|academic(?:\s*details?)?)(?:[\s\/,&]+(?:qualifications?|degree|details?))*$/i,
  },
  {
    key: 'education',
    regex:
      /^(?:10th|12th|xth|xiith|matric|graduation|post\s*graduation|b\.?\s*tech(?:\s*\([^)]*\))?|m\.?\s*tech(?:\s*\([^)]*\))?|b\.?\s*e\.?(?:\s*\([^)]*\))?|m\.?\s*b\.?\s*a\.?|m\.?\s*b\.?\s*b\.?\s*s\.?|b\.?\s*sc\.?|m\.?\s*sc\.?|b\.?\s*com\.?|m\.?\s*com\.?|bca|mca|bba|ph\.?\s*d\.?)$/i,
    keepLabel: true,
  },
  // 11. Work / Service / Business / Company / Job (handles "Service/Business", "Job/Occupation", "Currently working", etc.)
  {
    key: 'workExperience',
    regex:
      /^(?:work\s*experience|current(?:ly)?\s*(?:job|working(?:\s*(?:as|at|in))?)|job(?:\s*(?:profile|title|details?))?|occupation|profession|career|working(?:\s*(?:as|at|in))?|company|organi[sz]ation|employer|designation|employment|experience|service|business|posted\s*at|posting)(?:[\s\/,&]+(?:service|business|occupation|profession|job|company|designation|experience|work))*$/i,
    contextBindable: true,
  },
  // 12. Father & Mother (handles "Father's Name & Occupation", "Mother'sName,occupation", "Father Name", etc.)
  {
    key: 'father',
    regex:
      /^father(?:'?s)?(?:\s*[\s,&\/]*\s*(?:name|details?|occupation|profession|job|info|qualification))*$/i,
  },
  {
    key: 'mother',
    regex:
      /^mother(?:'?s)?(?:\s*[\s,&\/]*\s*(?:name|details?|occupation|profession|job|info|qualification))*$/i,
  },
  // 13. Siblings
  {
    key: 'sibling',
    regex:
      /^(?:(?:elder|younger|first|second|third|1st|2nd|3rd)\s*(?:brother|sister)s?)$/i,
    keepLabel: true,
  },
  {
    key: 'sibling',
    regex: /^(?:siblings?|brothers?\s*(?:&|and|\/)\s*sisters?|brothers?|sisters?)$/i,
  },
  // 14. Partner Preference
  {
    key: 'preference',
    regex:
      /^(?:(?:partner\s*)?preferences?|expectations?|looking\s*for|desired\s*partner|requirements?)$/i,
  },
];

// Fallback prefix match ONLY for lines with NO separator at all (e.g. "16.Mobile No. 9416350399")
const NO_SEP_PREFIX_PATTERNS = [
  {
    key: 'mobile',
    regex:
      /^(?:(father|mother|parents?|family|home|self)(?:'?s)?\s+)?(?:contact|mobile|mob\.?|phone|ph\.?|whatsapp|tel\.?)(?:\s*(?:no\.?|number))?(?=\s+[\+\d])/i,
    tagGroup: 1,
  },
  { key: 'name', regex: /^(?:full\s*)?name(?=\s+[A-Za-z])/i },
  { key: 'dob', regex: /^(?:d\.?\s*o\.?\s*b\.?|date\s*of\s*birth)(?=\s+\d)/i },
  { key: 'height', regex: /^height(?=\s+\d)/i },
  { key: 'address', regex: /^(?:present\s+|permanent\s+)?address(?=\s+\S)/i },
];

export function calculateAge(dobStr) {
  if (!dobStr) return null;
  const cleaned = dobStr.trim().replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, '$1');

  let day, month, year;

  const dmy = cleaned.match(/(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{2,4})/);
  if (dmy) {
    day = parseInt(dmy[1], 10);
    month = parseInt(dmy[2], 10);
    year = parseInt(dmy[3], 10);
    if (year < 100) year += year > 30 ? 1900 : 2000;
    if (month > 12 && day <= 12) {
      const tmp = day;
      day = month;
      month = tmp;
    }
  } else {
    const ymd = cleaned.match(/(\d{4})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]\s*(\d{1,2})/);
    if (ymd) {
      year = parseInt(ymd[1], 10);
      month = parseInt(ymd[2], 10);
      day = parseInt(ymd[3], 10);
    } else {
      const parsed = new Date(cleaned);
      if (!Number.isNaN(parsed.getTime())) {
        year = parsed.getFullYear();
        month = parsed.getMonth() + 1;
        day = parsed.getDate();
      }
    }
  }

  if (
    !year ||
    !month ||
    !day ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    year < 1940 ||
    year > 2020
  ) {
    return null;
  }

  const today = new Date();
  let age = today.getFullYear() - year;
  const m = today.getMonth() + 1 - month;
  if (m < 0 || (m === 0 && today.getDate() < day)) {
    age--;
  }
  return age >= 0 && age < 100 ? age : null;
}

function normalizeWhitespace(str = '') {
  return str
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F\u3000]/g, ' ') // non-breaking & unicode spaces
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '') // invisible zero-width / word joiners
    .trim();
}

function stripWhatsAppPrefix(line) {
  let s = normalizeWhitespace(line);
  // Bracketed WhatsApp copy-paste: "[6:21 pm, 16/12/2026] Neel: ..." or "[16/12/2026, 6:21 pm] Neel: ..."
  s = s.replace(
    /^\[\s*(?:\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\s*,\s*\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4}|\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4},?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?)\s*\]\s*[^:]{1,40}:\s*/i,
    ''
  );
  // Plain WhatsApp export: "16/12/2026, 6:21 pm - Neel: ..."
  s = s.replace(
    /^\d{1,2}[\/\-\.]\d{1,2}[\/\-\.]\d{2,4},?\s*\d{1,2}:\d{2}(?::\d{2})?\s*(?:am|pm)?\s*-\s*[^:]{1,40}:\s*/i,
    ''
  );
  return s.trim();
}

function stripLeadingNoise(line) {
  let s = stripWhatsAppPrefix(line);
  // Strip leading emojis, pictographs, unicode keycap digits (1️⃣, ⿡), bullets, and symbols
  s = s.replace(/^[\p{Extended_Pictographic}\uFE0F\u200D\u20E3\u2F00-\u2FDF\u2600-\u27BF]+/gu, '').trim();
  // Strip sub-item labels like "(A) ", "(B) ", "(1) "
  s = s.replace(/^\([A-Za-z0-9]{1,2}\)\s*/, '');
  // Strip leading numbering with ., ,, ), -, :, or whitespace (e.g. "1,Name", "6 .Education", "7 Marital Status", "15.:-Address")
  // Avoid stripping "10th" or "12th"
  s = s.replace(/^(?:(?!\d{1,2}(?:st|nd|rd|th)\b)\d{1,2}\s*(?:[\.,\)\-:]+\s*|\s+)|[•\-\*▪▸►➤✓✔]+\s*)+/i, '');
  // Strip stray leading punctuation/separators
  s = s.replace(/^[:=\-\.,\s]+/, '').trim();
  return s;
}

function isListPrefixed(line) {
  const t = normalizeWhitespace(line);
  return /^(?:\d{1,2}\s*(?:[\.,\)\-:]|\s+[A-Za-z])|[•\-\*▪▸►➤✓✔]|[\p{Extended_Pictographic}])/u.test(t);
}

function capitalize(str = '') {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
}

function cleanValue(val = '') {
  return normalizeWhitespace(val)
    .replace(/^[:=\-–—>~]+\s*/, '') // strip any stray leading =, :, -, >
    .replace(/\s+/g, ' ')
    .trim();
}

// Split a cleaned line into { label, value } on ANY common biodata separator:
// :=, : =, :-, : -, =, :, =>, ->, –, —, " - ", "- ", or tight "-" for known labels (e.g. "DOB-01/03/1997")
function splitLabelAndValue(cleaned) {
  // Primary match: explicit separator (:, =, =>, ->, –, —, " - ", or "- " after label)
  // Allows leading "10th" / "12th" as well as alphabetic labels.
  const m = cleaned.match(
    /^((?:10th|12th|[A-Za-z])[A-Za-z0-9\s\.'\/,&()]{0,44}?)\s*(?:[:=]+\s*[\-–—=>~]*|[\-–—=>~]*\s*[:=]+|=>|->|[–—]|\s+-\s+|-\s+)\s*(.+)$/i
  );
  if (m) {
    const rawLabel = m[1].replace(/[\.\s]+$/, '').trim();
    const value = cleanValue(m[2]);
    if (rawLabel && value) return { rawLabel, value };
  }

  // Tight hyphen fallback (no spaces around "-"), ONLY if the left side matches a known field label
  // e.g. "DOB-01/03/1997", "B.TECH(MECH.)-Amity University"
  const tight = cleaned.match(
    /^((?:10th|12th|[A-Za-z])[A-Za-z0-9\s\.'\/,&()]{0,36}?)-([^\s].*)$/i
  );
  if (tight) {
    const rawLabel = tight[1].replace(/[\.\s]+$/, '').trim();
    const value = cleanValue(tight[2]);
    if (rawLabel && value && matchLabelRule(rawLabel)) {
      return { rawLabel, value };
    }
  }

  return null;
}

// Detect a bare field heading with empty value on that line (e.g. "7. Education-")
function matchEmptyFieldHeader(cleaned) {
  const m = cleaned.match(/^([A-Za-z][A-Za-z0-9\s\.'\/,&()]{0,40}?)\s*[:=\-–—>]+\s*$/);
  if (!m) return null;
  const rawLabel = m[1].replace(/[\.\s]+$/, '').trim();
  const matched = matchLabelRule(rawLabel);
  if (!matched) return null;
  return { key: matched.rule.key, rawLabel };
}

function matchLabelRule(rawLabel) {
  // Normalize label slightly for matching (collapse spaces, handle "Mother'sName,occupation")
  const norm = rawLabel
    .replace(/([a-z])([A-Z])/g, '$1 $2') // split camel/missing space like "Mother'sName" -> "Mother's Name"
    .replace(/('s)([A-Za-z])/gi, '$1 $2') // "Mother'sName" -> "Mother's Name"
    .replace(/\s+/g, ' ')
    .trim();

  for (const rule of LABEL_RULES) {
    const match = norm.match(rule.regex);
    if (match) {
      return { rule, match, normLabel: norm };
    }
  }
  return null;
}

function formatMatchedValue(rule, match, rawLabel, value) {
  const rawTag = rule.tagGroup ? (match[rule.tagGroup] || '').trim() : '';

  if (rule.keepLabel) {
    return `${rawLabel}: ${value}`;
  }
  if (rule.key === 'mobile' && rawTag) {
    return `${value} (${capitalize(rawTag)})`;
  }
  if (rule.key === 'gotrasToAvoid' && rawTag) {
    return `${capitalize(rawTag)}: ${value}`;
  }
  if (rule.key === 'address' && rawTag) {
    const tagLower = rawTag.toLowerCase().replace(/\.$/, '');
    if (
      tagLower.startsWith('native') ||
      tagLower === 'village' ||
      tagLower === 'vill' ||
      tagLower === 'originally from' ||
      tagLower === 'hometown' ||
      tagLower === 'home town'
    ) {
      return `Native: ${value}`;
    }
    if (tagLower === 'present' || tagLower === 'current' || tagLower === 'permanent') {
      return `${capitalize(tagLower)}: ${value}`;
    }
  }
  return value;
}

function extractKeyValue(line) {
  const cleaned = stripLeadingNoise(line);
  if (!cleaned) return null;

  // Skip pure section headings like "Bio Data", "Family Details"
  const headingCandidate = cleaned.replace(/[:=\-\s]+$/, '').trim();
  if (SECTION_HEADER_REGEX.test(headingCandidate) && !splitLabelAndValue(cleaned)) {
    return { key: 'header' };
  }

  // 1. Primary path: Split into (Label, Value) on separator FIRST, then classify Label
  const split = splitLabelAndValue(cleaned);
  if (split) {
    const matched = matchLabelRule(split.rawLabel);
    if (matched) {
      const formattedValue = formatMatchedValue(
        matched.rule,
        matched.match,
        split.rawLabel,
        split.value
      );
      return {
        key: matched.rule.key,
        value: formattedValue,
        rawLabel: split.rawLabel,
        contextBindable: Boolean(matched.rule.contextBindable),
      };
    }

    // Any other recognized "Label := Value" -> cleanly goes to More Info!
    return {
      key: 'moreInfo',
      label: split.rawLabel,
      value: split.value,
    };
  }

  // 1b. Bare field header whose values follow on the next lines (e.g. "7. Education-")
  const emptyHeader = matchEmptyFieldHeader(cleaned);
  if (emptyHeader) {
    return {
      key: emptyHeader.key,
      value: '',
      rawLabel: emptyHeader.rawLabel,
      isFieldHeader: true,
    };
  }

  // 2. Fallback path: No separator on line (e.g., "Mobile No. 9416350399, 8168013718")
  for (const field of NO_SEP_PREFIX_PATTERNS) {
    const match = cleaned.match(field.regex);
    if (match) {
      const val = cleanValue(cleaned.slice(match[0].length));
      if (!val) continue;
      const formattedValue = formatMatchedValue(field, match, match[0].trim(), val);
      return {
        key: field.key,
        value: formattedValue,
        rawLabel: match[0].trim(),
        contextBindable: false,
      };
    }
  }

  return null;
}

function extractPhoneNumbers(text) {
  if (!text) return [];
  const matches = text.match(/(?:\+91[\s\-]?|0)?[6-9]\d{4}[\s\-]?\d{5}\b/g) || [];
  const seenDigits = new Set();
  const unique = [];
  for (const raw of matches) {
    const digits = raw.replace(/\D/g, '').slice(-10);
    if (digits.length === 10 && !seenDigits.has(digits)) {
      seenDigits.add(digits);
      unique.push(raw.trim());
    }
  }
  return unique;
}

export function parseBiodataText(rawText) {
  const result = {
    name: '',
    gender: '',
    dob: '',
    age: null,
    pob: '',
    tob: '',
    height: '',
    maritalStatus: '',
    education: '',
    workExperience: '',
    salary: '',
    father: '',
    mother: '',
    sibling: '',
    preference: '',
    gotrasToAvoid: '',
    address: '',
    mobile: '',
    moreInfo: '',
    rawText: rawText.trim(),
  };

  const moreInfoItems = [];

  const rawLines = rawText.replace(/\r\n/g, '\n').split('\n');
  const lines = rawLines.map((l) => normalizeWhitespace(l)).filter(Boolean);

  let lastKey = null;

  for (const rawLine of rawLines) {
    const line = normalizeWhitespace(rawLine);
    if (!line) {
      // Blank line separates paragraphs / WhatsApp remarks -> stop appending to previous field
      lastKey = null;
      continue;
    }

    const hadWhatsAppPrefix = stripWhatsAppPrefix(line) !== line;
    if (hadWhatsAppPrefix) {
      lastKey = null;
    }

    const listPrefixed = isListPrefixed(line);
    const kv = extractKeyValue(line);

    if (kv?.key === 'header') {
      lastKey = null;
      continue;
    }

    if (kv && kv.key === 'moreInfo') {
      moreInfoItems.push(kv.label ? `${kv.label}: ${kv.value}` : kv.value);
      lastKey = 'moreInfo';
      continue;
    }

    if (kv) {
      if (kv.isFieldHeader) {
        lastKey = kv.key;
        continue;
      }

      // Context-aware: if "Job:" / "Occupation:" comes right after Father or Mother
      // and candidate's own workExperience is already populated, attach it to Father/Mother!
      if (
        kv.contextBindable &&
        (lastKey === 'father' || lastKey === 'mother') &&
        result.workExperience
      ) {
        result[lastKey] = `${result[lastKey]} (${kv.value})`.trim();
        continue;
      }

      if (result[kv.key]) {
        result[kv.key] = `${result[kv.key]}; ${kv.value}`.trim();
      } else {
        result[kv.key] = kv.value;
      }
      lastKey = kv.key;
      continue;
    }

    const cleaned = stripLeadingNoise(line);
    if (!cleaned) continue;

    // Lightweight Hinglish / freeform WhatsApp note patterns
    const hinglishGotra = cleaned.match(
      /^(father|mother|dadi|nani|self|paternal|maternal)\s+(?:ka|ki|ke)\s+(.+?)(?:\s+gotra)?$/i
    );
    if (hinglishGotra && (/\bgotra\b/i.test(cleaned) || lastKey === 'gotrasToAvoid')) {
      const entry = `${capitalize(hinglishGotra[1])}: ${hinglishGotra[2].trim()}`;
      result.gotrasToAvoid = result.gotrasToAvoid
        ? `${result.gotrasToAvoid}; ${entry}`
        : entry;
      lastKey = 'gotrasToAvoid';
      continue;
    }

    if (/^no\s+siblings?$/i.test(cleaned) && !result.sibling) {
      result.sibling = 'No siblings';
      lastKey = 'sibling';
      continue;
    }

    if (/^(?:aunty|mother|mom)\s+(.+)$/i.test(cleaned) && !result.mother) {
      const mMatch = cleaned.match(/^(?:aunty|mother|mom)\s+(.+)$/i);
      result.mother = mMatch[1].trim();
      lastKey = 'mother';
      continue;
    }

    if (
      !result.salary &&
      /\b\d+(?:\.\d+)?\s*(?:lpa|l\b|lac|lakh|lakhs|cr|crore)\s*(?:pckg|pkg|package|ctc|salary)?/i.test(
        cleaned
      ) &&
      cleaned.length < 40
    ) {
      result.salary = cleaned;
      lastKey = 'salary';
      continue;
    }

    if (listPrefixed) {
      moreInfoItems.push(cleaned);
      lastKey = 'moreInfo';
    } else if (lastKey && lastKey !== 'moreInfo') {
      // Standalone short lines like "No Dowry" after Preference -> keep in More Info if clearly a separate remark,
      // otherwise append as continuation of previous field.
      if (/^no\s+dowry\b/i.test(cleaned)) {
        moreInfoItems.push(cleaned);
      } else if (result[lastKey]) {
        const sep = lastKey === 'education' || lastKey === 'sibling' ? '; ' : ' ';
        result[lastKey] = `${result[lastKey]}${sep}${cleaned}`.trim();
      } else {
        result[lastKey] = cleaned;
      }
    } else {
      moreInfoItems.push(cleaned);
    }
  }

  // If DOB contains an embedded time (e.g. "19-07-1997, 4:05 PM"), split it cleanly into dob + tob
  if (result.dob && !result.tob) {
    const timeMatch = result.dob.match(/,?\s*(\d{1,2}[:\.]\d{2}\s*(?:am|pm|a\.m\.|p\.m\.))/i);
    if (timeMatch) {
      result.tob = timeMatch[1].trim();
      result.dob = result.dob
        .replace(timeMatch[0], '')
        .replace(/[,\-\s]+$/, '')
        .trim();
    }
  }

  // Fallback: if name wasn't labelled, pick first meaningful non-header line
  if (!result.name && lines.length > 0) {
    for (const line of lines) {
      const cleaned = stripLeadingNoise(line);
      if (cleaned && !SECTION_HEADER_REGEX.test(cleaned) && cleaned.length < 80) {
        result.name = cleaned;
        break;
      }
    }
  }

  // Fallback phone scanner: ensure ANY 10-digit Indian phone numbers in rawText are captured in mobile
  const existingMobileDigits = new Set(
    (result.mobile.match(/\d{10,12}/g) || []).map((d) => d.slice(-10))
  );
  const allFoundPhones = extractPhoneNumbers(rawText);
  const missingPhones = allFoundPhones.filter(
    (p) => !existingMobileDigits.has(p.replace(/\D/g, '').slice(-10))
  );
  if (missingPhones.length > 0) {
    result.mobile = result.mobile
      ? `${result.mobile}; ${missingPhones.join(', ')}`
      : missingPhones.join(', ');
  }

  // Deduplicate and format moreInfo
  const uniqueMore = Array.from(
    new Set(moreInfoItems.map((s) => s.replace(/\s+/g, ' ').trim()))
  ).filter(Boolean);
  result.moreInfo = uniqueMore.join('\n');

  // Normalize extra spaces in all single-line string fields
  for (const k of Object.keys(result)) {
    if (typeof result[k] === 'string' && k !== 'rawText' && k !== 'moreInfo') {
      result[k] = result[k].replace(/\s+/g, ' ').trim();
    }
  }

  if (!result.gender) {
    result.gender = 'Male';
  }
  result.age = calculateAge(result.dob);
  return result;
}

export function splitBulkBiodatas(rawText) {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  if (/^\s*[-=*]{3,}\s*$/m.test(normalized)) {
    return normalized
      .split(/^\s*[-=*]{3,}\s*$/m)
      .map((b) => b.trim())
      .filter(Boolean);
  }

  const lines = normalized.split('\n');
  const blocks = [];
  let current = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = normalizeWhitespace(line);
    const isStartOfNew =
      current.length >= 3 &&
      (/^(?:1\s*[\.,\)\-:]\s*|1\s+|[•\-\*]\s*)?(?:full\s*)?name\s*(?::=|:-|:|=|-|\.)/i.test(trimmed) ||
        /^bio[\s\-]*data/i.test(stripLeadingNoise(trimmed)));

    if (isStartOfNew) {
      blocks.push(current.join('\n').trim());
      current = [line];
    } else {
      current.push(line);
    }
  }

  if (current.length > 0) {
    blocks.push(current.join('\n').trim());
  }

  return blocks.filter(Boolean);
}

export function stripHonorifics(name = '') {
  let clean = name.trim();
  while (HONORIFICS_REGEX.test(clean)) {
    clean = clean.replace(HONORIFICS_REGEX, '').trim();
  }
  return clean;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'from', 'one', 'two', 'year', 'years', 'also', 'worked',
  'working', 'pursuing', 'in', 'at', 'of', 'to', 'on', 'by', 'as', 'an', 'a', 'is',
  'retd', 'govt', 'sector', 'huda', 'house', 'road', 'near', 'colony', 'nagar', 'vihar',
  'phase', 'floor', 'flat', 'street', 'gali', 'dist', 'district', 'state', 'india',
  'present', 'native', 'village', 'permanent', 'current', 'holds', 'firm', 'qualified',
]);

export function extractSearchContext(record) {
  const displayName = (record.name || '').trim();
  const cleanName = stripHonorifics(displayName);
  const nameParts = cleanName.split(/\s+/).filter(Boolean);
  const firstName = nameParts[0] || '';
  const lastName = nameParts.length > 1 ? nameParts[nameParts.length - 1] : '';

  const careerRaw = `${record.education || ''} ${record.workExperience || ''}`;
  const careerTokens = Array.from(
    new Set(
      careerRaw
        .replace(/[^\w\s]/g, ' ')
        .split(/\s+/)
        .map((w) => w.trim())
        .filter((w) => w.length >= 2 && !STOP_WORDS.has(w.toLowerCase()) && !/^\d+$/.test(w))
    )
  ).slice(0, 6);

  const cityHints = [];
  const locSources = [record.pob, record.address, record.workExperience].filter(Boolean).join(', ');
  const knownCityMatches = locSources.match(
    /\b(New Delhi|Delhi|Dwarka|Dawarka|Najafgarh|Rohini|Rohtak|Bhiwani|Charkhi Dadri|Dadri|Mohali|Chandigarh|Gurugram|Gurgaon|Noida|Faridabad|Hisar|Sonipat|Panipat|Karnal|Rewari|Jhajjar|Bahadurgarh|Gwalior|Jaipur|Mumbai|Bengaluru|Bangalore|Pune|Hyderabad|Chennai|Kolkata|Ahmedabad|Lucknow|Dehradun|Shimla|Panchkula|Ambala|Sirsa|Jind|Kaithal|Kurukshetra|Preston|London|England|UK)\b/gi
  );
  if (knownCityMatches) {
    for (const m of knownCityMatches) {
      const norm = m.toLowerCase() === 'dawarka' ? 'Dwarka' : m;
      if (!cityHints.some((c) => c.toLowerCase() === norm.toLowerCase())) {
        cityHints.push(norm);
      }
    }
  }
  if (cityHints.length === 0 && record.pob) {
    cityHints.push(record.pob.trim());
  }

  return {
    displayName,
    cleanName,
    firstName,
    lastName,
    careerTokens,
    cityHints: cityHints.slice(0, 4),
  };
}

export function buildSmartQueries(record) {
  const ctx = extractSearchContext(record);
  const qName = ctx.cleanName || ctx.displayName;
  const topCareer = ctx.careerTokens.slice(0, 3).join(' ');
  const topCareerOr = ctx.careerTokens.slice(0, 3).join(' OR ');
  const topCitiesOr = ctx.cityHints.slice(0, 3).join(' OR ');
  const firstCity = ctx.cityHints[0] || '';

  const enc = (s) => encodeURIComponent(s.trim());

  return {
    context: ctx,
    linkedin: [
      {
        label: 'Best Match (Name + Career)',
        query: `site:linkedin.com/in "${qName}" ${topCareerOr}`.trim(),
        url: `https://www.google.com/search?q=${enc(`site:linkedin.com/in "${qName}" ${topCareerOr}`)}`,
      },
      {
        label: 'Name + City',
        query: `site:linkedin.com/in "${qName}" ${topCitiesOr}`.trim(),
        url: `https://www.google.com/search?q=${enc(`site:linkedin.com/in "${qName}" ${topCitiesOr}`)}`,
      },
      {
        label: 'Open Directly on LinkedIn',
        query: `${qName} ${firstCity}`.trim(),
        url: `https://www.linkedin.com/search/results/people/?keywords=${enc(`${qName} ${firstCity}`.trim())}`,
      },
    ],
    google: [
      {
        label: 'Exact Name + Profession',
        query: `"${qName}" ${topCareer}`.trim(),
        url: `https://www.google.com/search?q=${enc(`"${qName}" ${topCareer}`)}`,
      },
      {
        label: 'Exact Name + City',
        query: `"${qName}" ${topCitiesOr}`.trim(),
        url: `https://www.google.com/search?q=${enc(`"${qName}" ${topCitiesOr}`)}`,
      },
      {
        label: 'Exact Name Only',
        query: `"${qName}"`,
        url: `https://www.google.com/search?q=${enc(`"${qName}"`)}`,
      },
    ],
    facebook: [
      {
        label: 'Google -> Facebook + City',
        query: `site:facebook.com "${qName}" ${topCitiesOr}`.trim(),
        url: `https://www.google.com/search?q=${enc(`site:facebook.com "${qName}" ${topCitiesOr}`)}`,
      },
      {
        label: 'Google -> Facebook Exact',
        query: `site:facebook.com "${qName}"`,
        url: `https://www.google.com/search?q=${enc(`site:facebook.com "${qName}"`)}`,
      },
      {
        label: 'Open Directly on Facebook',
        query: qName,
        url: `https://www.facebook.com/search/people/?q=${enc(qName)}`,
      },
    ],
    instagram: [
      {
        label: 'Google -> Instagram Exact',
        query: `site:instagram.com "${qName}"`,
        url: `https://www.google.com/search?q=${enc(`site:instagram.com "${qName}"`)}`,
      },
      {
        label: 'Google -> Instagram Handle',
        query: [
          'site:instagram.com',
          ctx.firstName ? `"${ctx.firstName}"` : '',
          ctx.lastName ? `"${ctx.lastName}"` : '',
          firstCity,
        ]
          .filter(Boolean)
          .join(' '),
        url: `https://www.google.com/search?q=${enc(
          [
            'site:instagram.com',
            ctx.firstName ? `"${ctx.firstName}"` : '',
            ctx.lastName ? `"${ctx.lastName}"` : '',
            firstCity,
          ]
            .filter(Boolean)
            .join(' ')
        )}`,
      },
      {
        label: 'Instagram + Career',
        query: `site:instagram.com "${qName}" ${ctx.careerTokens.slice(0, 2).join(' ')}`.trim(),
        url: `https://www.google.com/search?q=${enc(`site:instagram.com "${qName}" ${ctx.careerTokens.slice(0, 2).join(' ')}`)}`,
      },
    ],
  };
}
