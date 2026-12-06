'use client';

// Security confirmation modals: 2FA authenticator setup and permanent account deletion dialog.

import { AlertTriangle, KeyRound, QrCode } from 'lucide-react';

interface SecurityModalsProps {
  showMfaModal: boolean;
  setShowMfaModal: (open: boolean) => void;
  mfaCode: string;
  setMfaCode: (code: string) => void;
  onEnableMfa: () => void;
  showDeleteModal: boolean;
  setShowDeleteModal: (open: boolean) => void;
  deleteConfirmText: string;
  setDeleteConfirmText: (text: string) => void;
  onConfirmDelete: () => void;
}

export function SecurityModals({
  showMfaModal,
  setShowMfaModal,
  mfaCode,
  setMfaCode,
  onEnableMfa,
  showDeleteModal,
  setShowDeleteModal,
  deleteConfirmText,
  setDeleteConfirmText,
  onConfirmDelete,
}: SecurityModalsProps) {
  return (
    <>
      {showMfaModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-[#0e131b] border border-foreground/10 rounded-3xl p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-foreground/10 pb-3">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                <h3 className="text-sm font-bold text-white">Setup Authenticator App</h3>
              </div>
              <button onClick={() => setShowMfaModal(false)} className="text-slate-400 hover:text-white text-xs">
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Scan this QR code with Google Authenticator, 1Password, or Microsoft Authenticator, then enter the 6-digit confirmation code.
            </p>

            <div className="flex flex-col items-center justify-center p-4 bg-slate-900 rounded-2xl border border-foreground/10 space-y-3">
              <div className="w-36 h-36 bg-white rounded-xl p-2 flex items-center justify-center">
                <QrCode className="w-32 h-32 text-slate-950" />
              </div>
              <div className="font-mono text-xs text-amber-400 font-bold tracking-widest">
                HJ3K 89LP QW4R 7T99
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-mono uppercase text-slate-400">6-Digit Verification Code</label>
              <input
                type="text"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))}
                placeholder="123456"
                className="w-full h-11 text-center font-mono text-lg tracking-widest bg-slate-900 border border-foreground/10 rounded-xl text-white focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-foreground/10">
              <button
                onClick={() => setShowMfaModal(false)}
                className="px-4 py-2 rounded-xl bg-foreground/5 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={onEnableMfa}
                disabled={mfaCode.length !== 6}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-50"
              >
                Verify & Enable 2FA
              </button>
            </div>
          </div>
        </div>
      )}

      {showDeleteModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-md bg-[#0e131b] border border-rose-500/30 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-2 text-rose-400">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="text-sm font-bold text-white">Permanently Delete Account?</h3>
            </div>
            <p className="text-xs text-slate-300">
              All your student profile details, squad memberships, and personal messages will be permanently removed. To confirm, type <strong className="text-rose-400">DELETE</strong> below:
            </p>
            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="Type DELETE"
              className="w-full h-10 px-3 bg-slate-900 border border-rose-500/30 rounded-xl text-xs text-white focus:outline-none focus:border-rose-500"
            />
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setShowDeleteModal(false)}
                className="px-3.5 py-2 rounded-xl bg-foreground/5 text-slate-300 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  onConfirmDelete();
                }}
                disabled={deleteConfirmText !== 'DELETE'}
                className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold disabled:opacity-50"
              >
                Confirm Deletion
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
