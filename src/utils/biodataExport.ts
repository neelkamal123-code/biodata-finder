import { jsPDF } from 'jspdf';
import type { BiodataRecord, FamilyBiodata } from '../types';

export type BiodataTheme = 'royal' | 'modern' | 'rose';
export type ShareResult = 'shared' | 'downloaded' | 'cancelled';

const THEME_CONFIG: Record<
  BiodataTheme,
  {
    name: string;
    pageBg: string;
    cardBg: string;
    borderOuter: string;
    borderInner: string;
    headerBg: string;
    titleColor: string;
    accentColor: string;
    sectionBg: string;
    sectionBorder: string;
    labelColor: string;
    textColor: string;
    headingFont: string;
    // RGB tuples for jsPDF vector rendering
    pdfHeaderRgb: [number, number, number];
    pdfBorderRgb: [number, number, number];
    pdfAccentRgb: [number, number, number];
    pdfSectionBgRgb: [number, number, number];
    pdfLabelRgb: [number, number, number];
  }
> = {
  royal: {
    name: 'Classic Royal Gold',
    pageBg: '#faf6ef',
    cardBg: '#fffdf9',
    borderOuter: '#b8860b',
    borderInner: '#e5cf94',
    headerBg: 'linear-gradient(135deg, #6d1d2d 0%, #4b1120 100%)',
    titleColor: '#fff8e7',
    accentColor: '#9c6b16',
    sectionBg: '#fbf6ec',
    sectionBorder: '#ebd9b4',
    labelColor: '#6d1d2d',
    textColor: '#261c18',
    headingFont: "Georgia, 'Times New Roman', serif",
    pdfHeaderRgb: [109, 29, 45],
    pdfBorderRgb: [184, 134, 11],
    pdfAccentRgb: [156, 107, 22],
    pdfSectionBgRgb: [251, 246, 236],
    pdfLabelRgb: [109, 29, 45],
  },
  modern: {
    name: 'Modern Editorial',
    pageBg: '#f1f5f9',
    cardBg: '#ffffff',
    borderOuter: '#334155',
    borderInner: '#cbd5e1',
    headerBg: 'linear-gradient(135deg, #1e293b 0%, #312e81 100%)',
    titleColor: '#ffffff',
    accentColor: '#4338ca',
    sectionBg: '#f8fafc',
    sectionBorder: '#e2e8f0',
    labelColor: '#312e81',
    textColor: '#0f172a',
    headingFont: "'Segoe UI', Roboto, Arial, sans-serif",
    pdfHeaderRgb: [49, 46, 129],
    pdfBorderRgb: [51, 65, 85],
    pdfAccentRgb: [67, 56, 202],
    pdfSectionBgRgb: [248, 250, 252],
    pdfLabelRgb: [49, 46, 129],
  },
  rose: {
    name: 'Warm Heritage Rose',
    pageBg: '#fdf2f4',
    cardBg: '#fffcfd',
    borderOuter: '#be123c',
    borderInner: '#fecdd3',
    headerBg: 'linear-gradient(135deg, #9f1239 0%, #881337 100%)',
    titleColor: '#fff1f2',
    accentColor: '#be123c',
    sectionBg: '#fff5f7',
    sectionBorder: '#fecdd3',
    labelColor: '#9f1239',
    textColor: '#291a1f',
    headingFont: "Georgia, 'Times New Roman', serif",
    pdfHeaderRgb: [159, 18, 57],
    pdfBorderRgb: [190, 18, 60],
    pdfAccentRgb: [159, 18, 57],
    pdfSectionBgRgb: [255, 245, 247],
    pdfLabelRgb: [159, 18, 57],
  },
};

function esc(str = '') {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeSlug(name: string) {
  return (name || 'biodata').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Opens native mobile Share Tray with the attached File when supported; falls back cleanly to download on desktop.
export async function shareFileOrDownload(
  blob: Blob,
  filename: string,
  mimeType: string,
  title: string
): Promise<ShareResult> {
  try {
    const file = new File([blob], filename, { type: mimeType });
    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        files: [file],
      });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
  }
  triggerDownload(blob, filename);
  return 'downloaded';
}

export function openWhatsAppDirect(text: string) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

// === CRISP VECTOR A4 PDF GENERATOR (for direct mobile Share Tray!) ===

interface PdfSection {
  title: string;
  rows: { label: string; value: string }[];
}

function cleanPdfText(str = ''): string {
  // jsPDF standard fonts support Latin-1 cleanly; normalize Rupee symbol & smart quotes
  return str
    .replace(/₹/g, 'Rs. ')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function buildStyledPdfBlob(
  name: string,
  subtitle: string,
  sections: PdfSection[],
  theme: BiodataTheme = 'royal'
): Blob {
  const t = THEME_CONFIG[theme] || THEME_CONFIG.royal;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;
  const contentX = margin + 6;
  const contentW = pageW - (margin + 6) * 2;
  const labelW = 48;
  const valW = contentW - labelW - 4;

  const drawFrame = () => {
    doc.setDrawColor(...t.pdfBorderRgb);
    doc.setLineWidth(0.7);
    doc.roundedRect(margin, margin, pageW - margin * 2, pageH - margin * 2, 3, 3);
    doc.setLineWidth(0.25);
    doc.roundedRect(
      margin + 2,
      margin + 2,
      pageW - (margin + 2) * 2,
      pageH - (margin + 2) * 2,
      2,
      2
    );
  };

  drawFrame();

  // Header Banner
  const headerY = margin + 6;
  const headerH = subtitle ? 26 : 21;
  doc.setFillColor(...t.pdfHeaderRgb);
  doc.roundedRect(contentX, headerY, contentW, headerH, 2.5, 2.5, 'F');

  doc.setTextColor(255, 248, 235);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('MARRIAGE BIODATA', pageW / 2, headerY + 6.5, { align: 'center' });

  doc.setFont(theme === 'modern' ? 'helvetica' : 'times', 'bold');
  doc.setFontSize(19);
  doc.text(cleanPdfText(name), pageW / 2, headerY + 15, { align: 'center' });

  if (subtitle) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const subLines = doc.splitTextToSize(cleanPdfText(subtitle), contentW - 14);
    doc.text(subLines[0] || '', pageW / 2, headerY + 21.5, { align: 'center' });
  }

  let y = headerY + headerH + 6;
  const bottomLimit = pageH - margin - 8;

  for (const sec of sections) {
    const validRows = sec.rows.filter((r) => r.value && r.value.trim());
    if (validRows.length === 0) continue;

    // Ensure section header fits
    if (y + 16 > bottomLimit) {
      doc.addPage();
      drawFrame();
      y = margin + 10;
    }

    // Section title bar
    doc.setFillColor(...t.pdfSectionBgRgb);
    doc.setDrawColor(...t.pdfBorderRgb);
    doc.setLineWidth(0.2);
    doc.roundedRect(contentX, y, contentW, 7.5, 1.5, 1.5, 'FD');

    doc.setFont(theme === 'modern' ? 'helvetica' : 'times', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...t.pdfAccentRgb);
    doc.text(sec.title.toUpperCase(), contentX + 3.5, y + 5.2);
    y += 10.5;

    for (const row of validRows) {
      const valLines = doc.splitTextToSize(cleanPdfText(row.value), valW);
      const rowHeight = Math.max(5.5, valLines.length * 4.8 + 1.4);

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        drawFrame();
        y = margin + 10;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...t.pdfLabelRgb);
      doc.text(cleanPdfText(row.label), contentX + 2, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(31, 41, 55);
      doc.text(valLines, contentX + labelW + 4, y);

      y += rowHeight;
    }
    y += 3;
  }

  return doc.output('blob');
}

// === HTML / WORD BUILDERS ===

function rowHtml(label: string, value: string, labelColor: string) {
  if (!value?.trim()) return '';
  return `
    <tr>
      <td style="width: 30%; padding: 6px 10px 6px 0; font-weight: 600; color: ${labelColor}; vertical-align: top; font-size: 13px;">${esc(label)}</td>
      <td style="width: 70%; padding: 6px 0; color: #1f2937; vertical-align: top; font-size: 13px; line-height: 1.5;">${esc(value).replace(/\n/g, '<br/>')}</td>
    </tr>
  `;
}

export function buildStyledBiodataHtml(profile: FamilyBiodata, theme: BiodataTheme = 'royal') {
  const t = THEME_CONFIG[theme] || THEME_CONFIG.royal;

  const personalRows = [
    rowHtml('Full Name', profile.name, t.labelColor),
    rowHtml(
      'Date of Birth',
      profile.dob + (profile.age !== null ? ` (${profile.age} Years)` : ''),
      t.labelColor
    ),
    rowHtml('Place of Birth', profile.pob, t.labelColor),
    rowHtml('Time of Birth', profile.tob, t.labelColor),
    rowHtml('Height', profile.height, t.labelColor),
    rowHtml('Marital Status', profile.maritalStatus, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const eduRows = [
    ...(profile.educationItems || []).map((e) => rowHtml(e.label, e.value, t.labelColor)),
    rowHtml('Qualifications', profile.qualifications, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const careerRows = (profile.careerItems || [])
    .map((c) => rowHtml(c.label, c.value, t.labelColor))
    .filter(Boolean)
    .join('');

  const familyRows = [
    rowHtml('Father', profile.father, t.labelColor),
    rowHtml('Mother', profile.mother, t.labelColor),
    ...(profile.siblingItems || []).map((s) => rowHtml(s.label, s.value, t.labelColor)),
    rowHtml('Gotras', profile.gotras, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const lifestyleRows = [
    rowHtml('Hobbies & Interests', profile.hobbies, t.labelColor),
    rowHtml('Partner Preferences', profile.preferences, t.labelColor),
    rowHtml('More Info', profile.moreInfo, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const contactRows = [
    rowHtml('Present Address', profile.address, t.labelColor),
    rowHtml('Native Place', profile.nativePlace, t.labelColor),
    rowHtml('Contact Numbers', profile.contact, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const section = (title: string, rows: string) => {
    if (!rows) return '';
    return `
      <div style="margin-top: 16px; border: 1px solid ${t.sectionBorder}; border-radius: 10px; overflow: hidden;">
        <div style="background: ${t.sectionBg}; padding: 8px 16px; border-bottom: 1px solid ${t.sectionBorder}; font-family: ${t.headingFont}; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.accentColor};">
          ${esc(title)}
        </div>
        <div style="padding: 8px 16px;">
          <table style="width: 100%; border-collapse: collapse;">${rows}</table>
        </div>
      </div>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>${esc(profile.title || `Biodata of ${profile.name}`)}</title></head>
<body style="margin:0;padding:20px;background:${t.pageBg};font-family:'Segoe UI',Arial,sans-serif;color:${t.textColor};">
  <div style="max-width:780px;margin:0 auto;background:${t.cardBg};border:2px solid ${t.borderOuter};border-radius:14px;padding:8px;">
    <div style="border:1px solid ${t.borderInner};border-radius:10px;padding:22px 26px 26px;">
      <div style="background:${t.headerBg};color:${t.titleColor};border-radius:10px;padding:20px 24px;text-align:center;">
        <div style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;margin-bottom:6px;">Marriage Biodata</div>
        <h1 style="margin:0;font-family:${t.headingFont};font-size:26px;">${esc(profile.name)}</h1>
        ${profile.tagline ? `<div style="margin-top:6px;font-size:13px;">${esc(profile.tagline)}</div>` : ''}
      </div>
      ${section('Personal Details', personalRows)}
      ${section('Education & Qualifications', eduRows)}
      ${section('Career & Professional Details', careerRows)}
      ${section('Family Background', familyRows)}
      ${section('Hobbies & Partner Preferences', lifestyleRows)}
      ${section('Address & Contact Details', contactRows)}
    </div>
  </div>
</body>
</html>`;
}

// === SHWETA & SUCHITA EXPORT / SHARE FUNCTIONS ===

export async function shareOrDownloadFamilyPdf(
  profile: FamilyBiodata,
  theme: BiodataTheme
): Promise<ShareResult> {
  const sections: PdfSection[] = [
    {
      title: 'Personal Details',
      rows: [
        { label: 'Full Name', value: profile.name },
        {
          label: 'Date of Birth',
          value: profile.dob + (profile.age !== null ? ` (${profile.age} Years)` : ''),
        },
        { label: 'Place of Birth', value: profile.pob },
        { label: 'Time of Birth', value: profile.tob },
        { label: 'Height', value: profile.height },
        { label: 'Marital Status', value: profile.maritalStatus },
      ],
    },
    {
      title: 'Education & Qualifications',
      rows: [
        ...(profile.educationItems || []),
        { label: 'Qualifications', value: profile.qualifications },
      ],
    },
    {
      title: 'Career & Professional Details',
      rows: profile.careerItems || [],
    },
    {
      title: 'Family Background',
      rows: [
        { label: 'Father', value: profile.father },
        { label: 'Mother', value: profile.mother },
        ...(profile.siblingItems || []),
        { label: 'Gotras', value: profile.gotras },
      ],
    },
    {
      title: 'Hobbies & Partner Preferences',
      rows: [
        { label: 'Hobbies', value: profile.hobbies },
        { label: 'Preferences', value: profile.preferences },
        { label: 'More Info', value: profile.moreInfo },
      ],
    },
    {
      title: 'Address & Contact Details',
      rows: [
        { label: 'Present Address', value: profile.address },
        { label: 'Native Place', value: profile.nativePlace },
        { label: 'Contact Numbers', value: profile.contact },
      ],
    },
  ];

  const blob = buildStyledPdfBlob(profile.name, profile.tagline, sections, theme);
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(profile.name)}.pdf`,
    'application/pdf',
    `Biodata of ${profile.name}`
  );
}

export async function shareOrDownloadFamilyWord(
  profile: FamilyBiodata,
  theme: BiodataTheme
): Promise<ShareResult> {
  const html = buildStyledBiodataHtml(profile, theme);
  const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">${html.replace(/^<!doctype html>\s*<html[^>]*>/i, '')}`;
  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(profile.name)}.doc`,
    'application/msword',
    `Biodata of ${profile.name}`
  );
}

export function buildWhatsAppText(profile: FamilyBiodata) {
  const lines: string[] = [];
  lines.push(`📜 *${profile.title || `Biodata of ${profile.name}`}*`);
  lines.push('');
  lines.push(`• *Name :* ${profile.name}`);
  if (profile.dob)
    lines.push(`• *D.O.B :* ${profile.dob}${profile.age !== null ? ` (${profile.age} yrs)` : ''}`);
  if (profile.pob) lines.push(`• *P.O.B :* ${profile.pob}`);
  if (profile.tob) lines.push(`• *T.O.B :* ${profile.tob}`);
  if (profile.height) lines.push(`• *Height :* ${profile.height}`);
  if (profile.maritalStatus) lines.push(`• *Marital Status :* ${profile.maritalStatus}`);

  if (profile.educationItems?.length || profile.qualifications) {
    lines.push('');
    lines.push('🎓 *Education :*');
    for (const e of profile.educationItems || []) {
      if (e.value) lines.push(`${e.label} : ${e.value}`);
    }
    if (profile.qualifications) {
      lines.push('');
      lines.push(`🏅 *Qualifications :* ${profile.qualifications}`);
    }
  }

  if (profile.careerItems?.length) {
    lines.push('');
    lines.push('💼 *Career / Job :*');
    for (const c of profile.careerItems) {
      if (c.value) lines.push(`${c.label} : ${c.value}`);
    }
  }

  lines.push('');
  lines.push('👨‍👩‍👧 *Family :*');
  if (profile.father) lines.push(`Father : ${profile.father}`);
  if (profile.mother) lines.push(`Mother : ${profile.mother}`);
  if (profile.siblingItems?.length) {
    lines.push('Siblings :');
    for (const s of profile.siblingItems) {
      if (s.value) lines.push(`  • ${s.label} : ${s.value}`);
    }
  }

  if (profile.gotras) {
    lines.push('');
    lines.push(`🛕 *Gotras :* ${profile.gotras}`);
  }
  if (profile.hobbies) lines.push(`🎯 *Hobbies :* ${profile.hobbies}`);
  if (profile.preferences) {
    lines.push('');
    lines.push(`💡 *Preferences :* ${profile.preferences}`);
  }
  if (profile.moreInfo) {
    lines.push('');
    lines.push(`ℹ️ *More Info :* ${profile.moreInfo}`);
  }

  lines.push('');
  if (profile.address) lines.push(`🏡 *Address :* ${profile.address}`);
  if (profile.nativePlace) lines.push(`🌿 *Native Place :* ${profile.nativePlace}`);
  if (profile.contact) lines.push(`📞 *Contact :* ${profile.contact}`);

  return lines.join('\n');
}

export async function shareOrDownloadFamilyText(profile: FamilyBiodata): Promise<ShareResult> {
  const plain = buildWhatsAppText(profile).replace(/\*/g, '');
  const blob = new Blob([plain], { type: 'text/plain;charset=utf-8' });
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(profile.name)}.txt`,
    'text/plain',
    `Biodata of ${profile.name}`
  );
}

// === GROOM BIODATA SHARE & EXPORT (Clean Biodata Only — No Internal Tags, Status, Notes, or Online Links!) ===

export function buildGroomWhatsAppText(r: BiodataRecord) {
  const lines: string[] = [];
  lines.push(`📜 *Biodata — ${r.name}*`);
  lines.push('');
  lines.push(`• *Gender:* ${r.gender || 'Male'}`);
  if (r.dob) lines.push(`• *D.O.B:* ${r.dob}${r.age !== null ? ` (${r.age} yrs)` : ''}`);
  if (r.pob) lines.push(`• *P.O.B:* ${r.pob}`);
  if (r.tob) lines.push(`• *T.O.B:* ${r.tob}`);
  if (r.height) lines.push(`• *Height:* ${r.height}`);
  if (r.maritalStatus) lines.push(`• *Marital Status:* ${r.maritalStatus}`);

  if (r.education || r.workExperience || r.salary) {
    lines.push('');
    lines.push('🎓 *Education & Career:*');
    if (r.education) lines.push(`Education: ${r.education}`);
    if (r.workExperience) lines.push(`Work: ${r.workExperience}`);
    if (r.salary) lines.push(`Salary / Package: ${r.salary}`);
  }

  if (r.father || r.mother || r.sibling || r.gotrasToAvoid) {
    lines.push('');
    lines.push('👨‍👩‍👧 *Family:*');
    if (r.father) lines.push(`Father: ${r.father}`);
    if (r.mother) lines.push(`Mother: ${r.mother}`);
    if (r.sibling) lines.push(`Siblings: ${r.sibling}`);
    if (r.gotrasToAvoid) lines.push(`Gotras: ${r.gotrasToAvoid}`);
  }

  if (r.preference) {
    lines.push('');
    lines.push(`💡 *Preference:* ${r.preference}`);
  }
  if (r.moreInfo) {
    lines.push('');
    lines.push(`ℹ️ *More Info:* ${r.moreInfo.replace(/\n/g, ' | ')}`);
  }

  if (r.address || r.mobile) {
    lines.push('');
    if (r.address) lines.push(`🏡 *Address:* ${r.address}`);
    if (r.mobile) lines.push(`📞 *Contact:* ${r.mobile}`);
  }

  return lines.join('\n');
}

export function buildGroomStyledHtml(r: BiodataRecord, theme: BiodataTheme = 'royal') {
  const t = THEME_CONFIG[theme] || THEME_CONFIG.royal;

  const personalRows = [
    rowHtml('Full Name', r.name, t.labelColor),
    rowHtml('Gender', r.gender || 'Male', t.labelColor),
    rowHtml('Date of Birth', r.dob + (r.age !== null ? ` (${r.age} Years)` : ''), t.labelColor),
    rowHtml('Place of Birth', r.pob, t.labelColor),
    rowHtml('Time of Birth', r.tob, t.labelColor),
    rowHtml('Height', r.height, t.labelColor),
    rowHtml('Marital Status', r.maritalStatus, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const careerRows = [
    rowHtml('Education', r.education, t.labelColor),
    rowHtml('Work Experience', r.workExperience, t.labelColor),
    rowHtml('Salary / Package', r.salary || '', t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const familyRows = [
    rowHtml('Father', r.father, t.labelColor),
    rowHtml('Mother', r.mother, t.labelColor),
    rowHtml('Siblings', r.sibling, t.labelColor),
    rowHtml('Gotras', r.gotrasToAvoid, t.labelColor),
    rowHtml('Preference', r.preference, t.labelColor),
    rowHtml('More Info', r.moreInfo || '', t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const contactRows = [
    rowHtml('Address', r.address, t.labelColor),
    rowHtml('Contact No.', r.mobile, t.labelColor),
  ]
    .filter(Boolean)
    .join('');

  const section = (title: string, rows: string) => {
    if (!rows) return '';
    return `
      <div style="margin-top: 16px; border: 1px solid ${t.sectionBorder}; border-radius: 10px; overflow: hidden;">
        <div style="background: ${t.sectionBg}; padding: 8px 16px; border-bottom: 1px solid ${t.sectionBorder}; font-family: ${t.headingFont}; font-size: 13px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: ${t.accentColor};">
          ${esc(title)}
        </div>
        <div style="padding: 8px 16px;">
          <table style="width: 100%; border-collapse: collapse;">${rows}</table>
        </div>
      </div>
    `;
  };

  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><title>Biodata - ${esc(r.name)}</title></head>
<body style="margin:0;padding:20px;background:${t.pageBg};font-family:'Segoe UI',Arial,sans-serif;color:${t.textColor};">
  <div style="max-width:780px;margin:0 auto;background:${t.cardBg};border:2px solid ${t.borderOuter};border-radius:14px;padding:8px;">
    <div style="border:1px solid ${t.borderInner};border-radius:10px;padding:22px 26px 26px;">
      <div style="background:${t.headerBg};color:${t.titleColor};border-radius:10px;padding:20px 24px;text-align:center;">
        <div style="font-size:11px;letter-spacing:0.22em;text-transform:uppercase;margin-bottom:6px;">Marriage Biodata</div>
        <h1 style="margin:0;font-family:${t.headingFont};font-size:25px;">${esc(r.name)}</h1>
        <div style="margin-top:6px;font-size:13px;">${esc([r.age !== null ? `${r.age} Years` : '', r.height, r.education].filter(Boolean).join(' • '))}</div>
      </div>
      ${section('Personal Details', personalRows)}
      ${section('Education & Career', careerRows)}
      ${section('Family & Preferences', familyRows)}
      ${section('Contact Details', contactRows)}
    </div>
  </div>
</body>
</html>`;
}

export async function shareOrDownloadGroomPdf(r: BiodataRecord): Promise<ShareResult> {
  const sections: PdfSection[] = [
    {
      title: 'Personal Details',
      rows: [
        { label: 'Full Name', value: r.name },
        { label: 'Gender', value: r.gender || 'Male' },
        {
          label: 'Date of Birth',
          value: r.dob + (r.age !== null ? ` (${r.age} Years)` : ''),
        },
        { label: 'Place of Birth', value: r.pob },
        { label: 'Time of Birth', value: r.tob },
        { label: 'Height', value: r.height },
        { label: 'Marital Status', value: r.maritalStatus },
      ],
    },
    {
      title: 'Education & Career',
      rows: [
        { label: 'Education', value: r.education },
        { label: 'Work Experience', value: r.workExperience },
        { label: 'Salary / Package', value: r.salary || '' },
      ],
    },
    {
      title: 'Family & Preferences',
      rows: [
        { label: 'Father', value: r.father },
        { label: 'Mother', value: r.mother },
        { label: 'Siblings', value: r.sibling },
        { label: 'Gotras', value: r.gotrasToAvoid },
        { label: 'Preference', value: r.preference },
        { label: 'More Info', value: r.moreInfo || '' },
      ],
    },
    {
      title: 'Contact Details',
      rows: [
        { label: 'Address', value: r.address },
        { label: 'Contact No.', value: r.mobile },
      ],
    },
  ];
  const subtitle = [r.age !== null ? `${r.age} Years` : '', r.height, r.education]
    .filter(Boolean)
    .join(' • ');
  const blob = buildStyledPdfBlob(r.name, subtitle, sections, 'royal');
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(r.name)}.pdf`,
    'application/pdf',
    `Biodata - ${r.name}`
  );
}

export async function shareOrDownloadGroomWord(r: BiodataRecord): Promise<ShareResult> {
  const html = buildGroomStyledHtml(r, 'royal');
  const wordHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">${html.replace(/^<!doctype html>\s*<html[^>]*>/i, '')}`;
  const blob = new Blob(['\ufeff', wordHtml], { type: 'application/msword;charset=utf-8' });
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(r.name)}.doc`,
    'application/msword',
    `Biodata - ${r.name}`
  );
}

export async function shareOrDownloadGroomText(r: BiodataRecord): Promise<ShareResult> {
  const plain = buildGroomWhatsAppText(r).replace(/\*/g, '');
  const blob = new Blob([plain], { type: 'text/plain;charset=utf-8' });
  return shareFileOrDownload(
    blob,
    `biodata-${safeSlug(r.name)}.txt`,
    'text/plain',
    `Biodata - ${r.name}`
  );
}

// === ADMIN-ONLY PHOTO SHARE & DOWNLOAD HELPERS ===

export async function sharePhotoFiles(
  photos: { url: string; filename: string }[],
  title: string
): Promise<ShareResult> {
  const files: File[] = [];
  for (const ph of photos) {
    const res = await fetch(ph.url, { credentials: 'include' });
    if (!res.ok) continue;
    const blob = await res.blob();
    files.push(new File([blob], ph.filename, { type: blob.type || 'image/jpeg' }));
  }
  if (files.length === 0) throw new Error('Could not load photos');

  try {
    if (navigator.share && navigator.canShare && navigator.canShare({ files })) {
      await navigator.share({ title, files });
      return 'shared';
    }
  } catch (err: any) {
    if (err?.name === 'AbortError') return 'cancelled';
  }

  // Fallback on desktop: download first/all photos
  for (const f of files) {
    triggerDownload(f, f.name);
  }
  return 'downloaded';
}

export async function downloadPhotoFile(url: string, filename: string) {
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok) throw new Error('Could not download photo');
  const blob = await res.blob();
  triggerDownload(blob, filename);
}
