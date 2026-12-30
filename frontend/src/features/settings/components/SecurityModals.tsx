'use client';

// Security confirmation modal: permanent account deletion dialog with password confirmation.

import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface SecurityModalsProps {
  showDeleteModal: boolean;
  setShowDeleteModal: (open: boolean) => void;
  deleteConfirmText: string;
  setDeleteConfirmText: (text: string) => void;
  deletePassword: string;
  setDeletePassword: (password: string) => void;
  requiresPassword?: boolean;
  deleteError?: string | null;
  deleting?: boolean;
  onConfirmDelete: () => void;
}

export function SecurityModals({
  showDeleteModal,
  setShowDeleteModal,
  deleteConfirmText,
  setDeleteConfirmText,
  deletePassword,
  setDeletePassword,
  requiresPassword = true,
  deleteError,
  deleting = false,
  onConfirmDelete,
}: SecurityModalsProps) {
  useEffect(() => {
    if (!showDeleteModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowDeleteModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showDeleteModal, setShowDeleteModal]);

  if (!showDeleteModal) return null;

  const canConfirm = deleteConfirmText === 'DELETE' && (!requiresPassword || deletePassword.length > 0) && !deleting;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
      onClick={() => setShowDeleteModal(false)}
    >
      <div
        className="w-full max-w-md bg-card border border-destructive/40 rounded-3xl p-6 shadow-2xl space-y-4 text-card-foreground"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            <h3 id="delete-account-title" className="text-sm font-bold text-foreground">
              Permanently Delete Account?
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setShowDeleteModal(false)}
            aria-label="Close dialog"
            className="p-1 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-muted-foreground leading-relaxed">
          Your profile and personal credentials will be permanently removed. Shared teams and projects you contributed to will remain intact for your teammates. Type <strong className="text-destructive">DELETE</strong> to confirm.
        </p>

        <div className="space-y-3">
          <input
            type="text"
            value={deleteConfirmText}
            onChange={(e) => setDeleteConfirmText(e.target.value)}
            placeholder="Type DELETE"
            className="w-full h-10 px-3 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-destructive"
          />

          {requiresPassword && (
            <input
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
              placeholder="Enter your current password"
              autoComplete="current-password"
              className="w-full h-10 px-3 bg-background border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-destructive"
            />
          )}

          {deleteError && (
            <p className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-xl px-3 py-2">
              {deleteError}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setShowDeleteModal(false)}
            className="px-3.5 py-2 rounded-xl bg-secondary text-secondary-foreground text-xs font-semibold hover:bg-secondary/80 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirmDelete}
            disabled={!canConfirm}
            className="px-3.5 py-2 rounded-xl bg-destructive hover:bg-destructive/90 text-destructive-foreground text-xs font-bold disabled:opacity-50 transition-colors"
          >
            {deleting ? 'Deleting…' : 'Confirm Deletion'}
          </button>
        </div>
      </div>
    </div>
  );
}
