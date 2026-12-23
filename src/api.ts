import type {
  BiodataRecord,
  CandidateDocument,
  ExternalSummaryReport,
  FamilyBiodata,
  GroomPhoto,
  ParsedBiodataDraft,
  PlatformKey,
  SearchCandidate,
  SmartQueriesResponse,
  SummaryStats,
  SyncConfig,
  TrackingStatus,
  UserRole,
} from './types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', ...(options?.headers || {}) },
    ...options,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const err = new Error(errBody.error || `Request failed (${res.status})`) as Error & {
      status?: number;
    };
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const api = {
  getAuthMe: () => request<{ role: UserRole }>('/api/auth/me'),

  login: (code: string) =>
    request<{ ok: boolean; role: UserRole }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),

  downgradeToViewer: () =>
    request<{ ok: boolean; role: UserRole }>('/api/auth/downgrade', {
      method: 'POST',
    }),

  logout: () =>
    request<{ ok: boolean; role: UserRole }>('/api/auth/logout', {
      method: 'POST',
    }),

  listBiodatas: () =>
    request<{
      records: BiodataRecord[];
      summary: SummaryStats;
      statuses: TrackingStatus[];
      role: UserRole;
    }>('/api/biodatas'),

  parseRawText: (
    rawText: string,
    useAi = false,
    attachments: { dataUrl: string; name?: string }[] = []
  ) =>
    request<{
      count: number;
      parsed: ParsedBiodataDraft[];
      aiUsed?: boolean;
      aiAvailable?: boolean;
      model?: string;
      mediaCount?: number;
    }>('/api/parse', {
      method: 'POST',
      body: JSON.stringify({ rawText, useAi, attachments }),
    }),

  createBiodatas: (items: Partial<BiodataRecord>[]) =>
    request<{ created: BiodataRecord[]; summary: SummaryStats }>('/api/biodatas', {
      method: 'POST',
      body: JSON.stringify({ items }),
    }),

  updateBiodata: (id: string, patch: Partial<BiodataRecord> & { statusNote?: string }) =>
    request<{ record: BiodataRecord; summary: SummaryStats }>(`/api/biodatas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  deleteBiodata: (id: string) =>
    request<{ ok: boolean; summary: SummaryStats }>(`/api/biodatas/${id}`, {
      method: 'DELETE',
    }),

  reparseBiodata: (id: string, useAi = false) =>
    request<{ record: BiodataRecord; summary: SummaryStats; aiUsed?: boolean }>(
      `/api/biodatas/${id}/reparse`,
      {
        method: 'POST',
        body: JSON.stringify({ useAi }),
      }
    ),

  generateAiSummary: (id: string) =>
    request<{
      record: BiodataRecord;
      summary: SummaryStats;
      imagesAnalyzed: number;
      model?: string;
    }>(`/api/biodatas/${id}/ai-summary`, {
      method: 'POST',
    }),

  parseExternalSummary: (
    id: string,
    payload: {
      rawText: string;
      useAi?: boolean;
      attachments?: { dataUrl: string; name?: string }[];
      save?: boolean;
    }
  ) =>
    request<{
      report: ExternalSummaryReport;
      record?: BiodataRecord;
      summary?: SummaryStats;
      aiUsed: boolean;
      aiAvailable?: boolean;
      model?: string;
    }>(`/api/biodatas/${id}/external-summary/parse`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getSmartQueries: (id: string) =>
    request<SmartQueriesResponse>(`/api/biodatas/${id}/queries`),

  searchProfiles: (id: string) =>
    request<{
      record: BiodataRecord;
      smartQueries: SmartQueriesResponse;
      candidates: Record<PlatformKey, SearchCandidate[]>;
      note: string;
      searchedAt: string;
    }>(`/api/biodatas/${id}/search`, { method: 'POST' }),

  uploadPhoto: (id: string, dataUrl: string, caption?: string) =>
    request<{ record: BiodataRecord; photo: GroomPhoto }>(`/api/biodatas/${id}/photos`, {
      method: 'POST',
      body: JSON.stringify({ dataUrl, caption }),
    }),

  deletePhoto: (id: string, photoId: string) =>
    request<{ record: BiodataRecord }>(`/api/biodatas/${id}/photos/${encodeURIComponent(photoId)}`, {
      method: 'DELETE',
    }),

  uploadDocument: (id: string, payload: { dataUrl: string; name: string; label?: string }) =>
    request<{ record: BiodataRecord; doc: CandidateDocument }>(`/api/biodatas/${id}/docs`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  renameDocument: (id: string, docId: string, label: string) =>
    request<{ record: BiodataRecord }>(
      `/api/biodatas/${id}/docs/${encodeURIComponent(docId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify({ label }),
      }
    ),

  deleteDocument: (id: string, docId: string) =>
    request<{ record: BiodataRecord }>(
      `/api/biodatas/${id}/docs/${encodeURIComponent(docId)}`,
      {
        method: 'DELETE',
      }
    ),

  listFamilyBiodatas: () =>
    request<{ profiles: FamilyBiodata[] }>('/api/family-biodatas'),

  updateFamilyBiodata: (id: string, patch: Partial<FamilyBiodata>) =>
    request<{ profile: FamilyBiodata }>(`/api/family-biodatas/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  uploadFamilyPhoto: (id: string, dataUrl: string, caption?: string) =>
    request<{ profile: FamilyBiodata; photo: GroomPhoto }>(`/api/family-biodatas/${id}/photos`, {
      method: 'POST',
      body: JSON.stringify({ dataUrl, caption }),
    }),

  deleteFamilyPhoto: (id: string, photoId: string) =>
    request<{ profile: FamilyBiodata }>(
      `/api/family-biodatas/${id}/photos/${encodeURIComponent(photoId)}`,
      { method: 'DELETE' }
    ),

  getSyncStatus: () =>
    request<{ config: SyncConfig; appsScriptTemplate: string }>('/api/sync/status'),

  updateSyncConfig: (
    patch: Partial<Pick<SyncConfig, 'autoSync' | 'spreadsheetId' | 'appsScriptWebhookUrl'>>
  ) =>
    request<{ config: SyncConfig }>('/api/sync/config', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  pushToSheets: () =>
    request<{ ok: boolean; groomsSynced: number; familySynced: number; config: SyncConfig }>(
      '/api/sync/push',
      { method: 'POST' }
    ),

  pullFromSheets: () =>
    request<{
      ok: boolean;
      updatedCount: number;
      records: BiodataRecord[];
      summary: SummaryStats;
      config: SyncConfig;
    }>('/api/sync/pull', { method: 'POST' }),
};

// Client-side image compression for fast mobile photo uploads (resizes huge phone camera shots cleanly)
export async function compressImageFile(file: File, maxDimension = 1400, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected photo'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image file'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas not supported'));
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}
