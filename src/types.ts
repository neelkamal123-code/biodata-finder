export type UserRole = 'admin' | 'viewer' | 'none';

export type TrackingStatus =
  | 'New'
  | 'Reviewed'
  | 'Contacted (Our Side)'
  | 'In Talks (Both Sides)'
  | 'Agreed'
  | 'Not Required';

export type ForPerson = 'Both' | 'Shweta' | 'Suchita';

export type PlatformKey = 'linkedin' | 'facebook' | 'instagram' | 'google';

export interface GroomPhoto {
  id: string;
  caption?: string;
  uploadedAt: string;
}

export interface ProfileLinks {
  linkedin: string;
  facebook: string;
  instagram: string;
  google: string;
}

export interface SearchCandidate {
  title: string;
  url: string;
  snippet: string;
  source: string;
  platform: PlatformKey;
  score: number;
  confidence: 'high' | 'medium' | 'low';
  matchedSignals: string[];
}

export interface SmartQueryItem {
  label: string;
  query: string;
  url: string;
}

export interface SmartQueriesResponse {
  context: {
    displayName: string;
    cleanName: string;
    firstName: string;
    lastName: string;
    careerTokens: string[];
    cityHints: string[];
  };
  linkedin: SmartQueryItem[];
  google: SmartQueryItem[];
  facebook: SmartQueryItem[];
  instagram: SmartQueryItem[];
}

export interface StatusHistoryEntry {
  status: TrackingStatus;
  at: string;
  note: string;
}

export interface AiAbbreviationItem {
  short: string;
  fullForm: string;
  context: string;
}

export type AiTimelineCategory = 'education' | 'work' | 'exam' | 'gap';

export interface AiTimelineEntry {
  category: AiTimelineCategory;
  dateRange: string;
  duration?: string;
  title: string;
  organization?: string;
  location?: string;
  details?: string;
  parallelWith?: string;
}

export interface AiCandidateSummary {
  content?: string;
  timeline?: AiTimelineEntry[];
  timelineHighlights?: string[];
  // Legacy multi-section fields kept optional for backwards compatibility with older saved summaries
  overview?: string;
  educationSummary?: string;
  experienceSummary?: string;
  familySummary?: string;
  imageObservations?: string;
  abbreviations?: AiAbbreviationItem[];
  generatedAt: string;
  model?: string;
}

export type ExternalBadgeTone = 'green' | 'amber' | 'blue' | 'rose' | 'indigo' | 'slate';

export interface ExternalSummaryBadge {
  label: string;
  tone: ExternalBadgeTone;
}

export type ProofLinkType =
  | 'pdf'
  | 'official'
  | 'result'
  | 'news'
  | 'profile'
  | 'map'
  | 'document'
  | 'link';

export interface ExternalProofLink {
  label: string;
  url: string;
  type: ProofLinkType;
  note?: string;
}

export interface ExternalKeyValueItem {
  label: string;
  value: string;
  badge?: string;
  tone?: ExternalBadgeTone;
}

export interface ExternalChecklistItem {
  text: string;
  status: 'verified' | 'pending' | 'warning' | 'info';
  detail?: string;
}

export interface ExternalTableData {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export type ExternalSectionKind =
  | 'record'
  | 'salary'
  | 'location'
  | 'checklist'
  | 'career'
  | 'education'
  | 'background'
  | 'general';

export interface ExternalSummarySection {
  id: string;
  title: string;
  kind?: ExternalSectionKind;
  badge?: ExternalSummaryBadge | null;
  summary?: string;
  keyValues?: ExternalKeyValueItem[];
  bullets?: string[];
  table?: ExternalTableData | null;
  checklist?: ExternalChecklistItem[];
  proofLinks?: ExternalProofLink[];
  defaultOpen?: boolean;
}

export interface ExternalSummaryReport {
  title: string;
  subjectName?: string;
  subtitle?: string;
  overview?: string;
  badges: ExternalSummaryBadge[];
  sections: ExternalSummarySection[];
  proofLinks: ExternalProofLink[];
  rawMarkdown?: string;
  parsedWithAi?: boolean;
  model?: string;
  updatedAt: string;
}

export interface CandidateDocument {
  id: string;
  name: string;
  label: string;
  mimeType: string;
  size: number;
  uploadedAt: string;
}

export interface BiodataRecord {
  id: string;
  name: string;
  gender: string;
  dob: string;
  age: number | null;
  pob: string;
  tob: string;
  height: string;
  maritalStatus: string;
  education: string;
  workExperience: string;
  salary?: string;
  father: string;
  mother: string;
  sibling: string;
  preference: string;
  gotrasToAvoid: string;
  address: string;
  mobile: string;
  moreInfo?: string;
  forPerson: ForPerson;
  status: TrackingStatus;
  notes: string;
  aiSummary?: AiCandidateSummary | null;
  aiSummaryVisibleToFamily?: boolean;
  externalSummary?: ExternalSummaryReport | null;
  externalSummaryVisibleToFamily?: boolean;
  externalDocs?: CandidateDocument[];
  profiles: ProfileLinks;
  photos: GroomPhoto[];
  discoveredCandidates: Record<PlatformKey, SearchCandidate[]>;
  lastSearchedAt: string | null;
  rawText: string;
  createdAt: string;
  updatedAt: string;
  statusHistory: StatusHistoryEntry[];
}

export interface ParsedBiodataDraft {
  name: string;
  gender: string;
  dob: string;
  age: number | null;
  pob: string;
  tob: string;
  height: string;
  maritalStatus: string;
  education: string;
  workExperience: string;
  salary: string;
  father: string;
  mother: string;
  sibling: string;
  preference: string;
  gotrasToAvoid: string;
  address: string;
  mobile: string;
  moreInfo: string;
  rawText: string;
}

export interface SummaryStats {
  total: number;
  newCount: number;
  reviewed: number;
  contacted: number;
  inTalks: number;
  agreed: number;
  notRequired: number;
  missingProfiles: number;
}

export interface LabeledItem {
  label: string;
  value: string;
}

export interface FamilyBiodata {
  id: string;
  title: string;
  name: string;
  tagline: string;
  dob: string;
  age: number | null;
  pob: string;
  tob: string;
  height: string;
  maritalStatus: string;
  educationItems: LabeledItem[];
  qualifications: string;
  careerItems: LabeledItem[];
  father: string;
  mother: string;
  siblingItems: LabeledItem[];
  gotras: string;
  hobbies: string;
  preferences: string;
  address: string;
  nativePlace: string;
  contact: string;
  moreInfo: string;
  photos?: GroomPhoto[];
  updatedAt: string;
}

export interface SyncConfig {
  account: string;
  folderId: string;
  folderName: string;
  folderUrl: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  autoSync: boolean;
  appsScriptWebhookUrl: string;
  lastSyncedAt: string | null;
  lastSyncStatus: 'ok' | 'error' | null;
  lastSyncError: string | null;
}


