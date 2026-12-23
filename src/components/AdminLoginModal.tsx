import React, { useState } from 'react';
import { X, Lock, ShieldCheck, Loader2, LogOut, Eye, EyeOff } from 'lucide-react';
import { api } from '../api';
import type { UserRole } from '../types';

interface AdminLoginModalProps {
  open: boolean;
  role: UserRole;
  onClose: () => void;
  onRoleChanged: (role: UserRole) => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  open,
  role,
  onClose,
  onRoleChanged,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleClose = () => {
    setShowPassword(false);
    setError(null);
    onClose();
  };

  const handleAdminUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.login(password.trim());
      if (res.role !== 'admin') {
        setError('That is not the master admin password.');
        return;
      }
      setPassword('');
      setShowPassword(false);
      onRoleChanged('admin');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Incorrect master password.');
    } finally {
      setLoading(false);
    }
  };

  const handleDowngrade = async () => {
    setLoading(true);
    try {
      await api.downgradeToViewer();
      onRoleChanged('viewer');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    setLoading(true);
    try {
      await api.logout();
      onRoleChanged('none');
      onClose();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {role === 'admin' ? (
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
            ) : (
              <Lock className="w-5 h-5 text-slate-600" />
            )}
            <h2 className="text-base font-bold text-slate-900">
              {role === 'admin' ? 'Admin Mode Active' : 'Admin Access'}
            </h2>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5">
          {role === 'admin' ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-600">
                You can add biodatas, upload photos, change statuses, search profiles, edit, delete, and sync Google Sheet.
              </p>
              <button
                onClick={handleDowngrade}
                disabled={loading}
                className="w-full py-3 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye className="w-4 h-4" />
                Switch to Family Viewer Mode
              </button>
              <button
                onClick={handleLogout}
                disabled={loading}
                className="w-full py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Lock Portal (Require PIN)
              </button>
            </div>
          ) : (
            <form onSubmit={handleAdminUnlock} className="space-y-4">
              <p className="text-sm text-slate-600">
                Enter the master password to unlock adding, editing, photo uploads, and profile finder.
              </p>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoFocus
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Master admin password"
                  className="w-full pl-3.5 pr-11 py-3 rounded-xl border border-slate-300 text-base text-slate-900 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  title={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {error && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
                  {error}
                </div>
              )}
              <button
                type="submit"
                disabled={loading || !password.trim()}
                className="w-full py-3 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                Unlock Admin Mode
              </button>
              <div className="pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full py-2 text-xs text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  Lock Portal
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
