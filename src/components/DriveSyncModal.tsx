import React, { useEffect, useState } from 'react';
import {
  X,
  Cloud,
  ExternalLink,
  RefreshCw,
  ArrowDownToLine,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  FileSpreadsheet,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { api } from '../api';
import type { BiodataRecord, SummaryStats, SyncConfig } from '../types';

interface DriveSyncModalProps {
  open: boolean;
  config: SyncConfig | null;
  appsScriptTemplate: string;
  onClose: () => void;
  onConfigUpdated: (config: SyncConfig) => void;
  onPulled: (records: BiodataRecord[], summary: SummaryStats, updatedCount: number) => void;
  onToast: (msg: string) => void;
}

export const DriveSyncModal: React.FC<DriveSyncModalProps> = ({
  open,
  config,
  appsScriptTemplate,
  onClose,
  onConfigUpdated,
  onPulled,
  onToast,
}) => {
  const [pushing, setPushing] = useState(false);
  const [pulling, setPulling] = useState(false);
  const [showWebhook, setShowWebhook] = useState(false);
  const [webhookInput, setWebhookInput] = useState('');
  const [savingWebhook, setSavingWebhook] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  useEffect(() => {
    if (config) {
      setWebhookInput(config.appsScriptWebhookUrl || '');
    }
  }, [config]);

  if (!open || !config) return null;

  const handleToggleAutoSync = async () => {
    try {
      const res = await api.updateSyncConfig({ autoSync: !config.autoSync });
      onConfigUpdated(res.config);
      onToast(res.config.autoSync ? 'Auto-Sync to Google Sheet enabled' : 'Auto-Sync paused');
    } catch {
      onToast('Failed to update sync setting');
    }
  };

  const handlePush = async () => {
    setPushing(true);
    try {
      const res = await api.pushToSheets();
      onConfigUpdated(res.config);
      onToast(`Synced ${res.groomsSynced} grooms & ${res.familySynced} biodatas to Google Sheet`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Sync to Google Sheet failed');
      api.getSyncStatus().then((s) => onConfigUpdated(s.config)).catch(() => {});
    } finally {
      setPushing(false);
    }
  };

  const handlePull = async () => {
    setPulling(true);
    try {
      const res = await api.pullFromSheets();
      onConfigUpdated(res.config);
      onPulled(res.records, res.summary, res.updatedCount);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Could not pull from Google Sheet');
    } finally {
      setPulling(false);
    }
  };

  const handleSaveWebhook = async () => {
    setSavingWebhook(true);
    try {
      const res = await api.updateSyncConfig({ appsScriptWebhookUrl: webhookInput });
      onConfigUpdated(res.config);
      onToast(webhookInput.trim() ? 'Apps Script webhook saved' : 'Webhook cleared (using direct CLI sync)');
    } finally {
      setSavingWebhook(false);
    }
  };

  const handleCopyScript = () => {
    navigator.clipboard.writeText(appsScriptTemplate);
    setCopiedScript(true);
    onToast('Apps Script copied to clipboard');
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Google Drive &amp; Sheet Sync</h2>
              <p className="text-xs text-slate-500">Connected account: {config.account}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Quick Links */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={config.spreadsheetUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 hover:bg-emerald-50 transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileSpreadsheet className="w-5 h-5 text-emerald-700 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-950 truncate">
                    Biodata Finder &amp; Tracker
                  </div>
                  <div className="text-[11px] text-emerald-700">Open Google Sheet</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-emerald-600 shrink-0" />
            </a>

            <a
              href={config.folderUrl}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 hover:bg-indigo-50 transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FolderOpen className="w-5 h-5 text-indigo-600 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 truncate">
                    {config.folderName}
                  </div>
                  <div className="text-[11px] text-indigo-700">Open Drive Folder</div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-indigo-500 shrink-0" />
            </a>
          </div>

          {/* Sync Status & Auto-Sync Toggle */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-semibold text-slate-800">
                  Auto-Sync on Every Change
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Automatically updates your Google Sheet whenever you change a status (Pending / Agreed / Not Required), add a biodata, or save profile links.
                </p>
              </div>
              <button
                onClick={handleToggleAutoSync}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                  config.autoSync ? 'bg-emerald-600' : 'bg-slate-300'
                }`}
                role="switch"
                aria-checked={config.autoSync}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition ${
                    config.autoSync ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="pt-2.5 border-t border-slate-200/80 flex items-center justify-between gap-2 text-xs">
              <span className="flex items-center gap-1.5 text-slate-600">
                {config.lastSyncStatus === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-500" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
                {config.lastSyncedAt
                  ? `Last synced: ${new Date(config.lastSyncedAt).toLocaleString()}`
                  : 'Ready to sync'}
              </span>
              <span className="text-[11px] text-slate-400">
                Tabs: Grooms Tracker &amp; Shweta &amp; Suchita
              </span>
            </div>

            {config.lastSyncError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-[11px] text-rose-700">
                {config.lastSyncError}
              </div>
            )}
          </div>

          {/* Push / Pull Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={handlePush}
              disabled={pushing || pulling}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-60 shadow-xs cursor-pointer"
            >
              {pushing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              {pushing ? 'Syncing to Sheet...' : 'Push All to Google Sheet'}
            </button>

            <button
              onClick={handlePull}
              disabled={pushing || pulling}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              title="Pull Status, Notes, and Profile Link updates edited directly inside Google Sheets"
            >
              {pulling ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-4 h-4" />
              )}
              {pulling ? 'Pulling from Sheet...' : 'Pull Edits from Sheet'}
            </button>
          </div>

          {/* Optional Standalone Apps Script Webhook */}
          <div className="border-t border-slate-200 pt-3">
            <button
              onClick={() => setShowWebhook((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-slate-500 hover:text-slate-700 cursor-pointer"
            >
              <span>Optional: Standalone Apps Script Webhook (for running outside Antigravity)</span>
              {showWebhook ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showWebhook && (
              <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Sync already works automatically right now. If you ever run <code className="bg-slate-200/70 px-1 rounded">npm run dev</code> from a regular terminal outside Antigravity, paste this script into your Sheet&apos;s <strong>Extensions → Apps Script</strong>, deploy as a Web App, and paste its URL below:
                </p>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={webhookInput}
                    onChange={(e) => setWebhookInput(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-2 sm:py-1.5 text-base sm:text-xs text-slate-800"
                  />
                  <button
                    onClick={handleSaveWebhook}
                    disabled={savingWebhook}
                    className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold hover:bg-slate-900 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                <button
                  onClick={handleCopyScript}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 hover:text-indigo-800 cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedScript ? 'Script Copied!' : 'Copy Apps Script Code'}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
