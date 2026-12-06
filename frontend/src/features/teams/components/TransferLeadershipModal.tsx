'use client';

// Modal for transferring squad ownership to another verified team member.

import { motion, AnimatePresence } from 'framer-motion';
import { Crown } from 'lucide-react';

interface TransferLeadershipModalProps {
  target: { id: string; name: string } | null;
  transferring: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function TransferLeadershipModal({
  target,
  transferring,
  onCancel,
  onConfirm,
}: TransferLeadershipModalProps) {
  return (
    <AnimatePresence>
      {target && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/60 backdrop-blur-xs">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            className="w-full max-w-sm bg-card border border-border rounded-2xl p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center gap-2.5 text-amber-500">
              <Crown className="w-5 h-5" />
              <h3 className="font-bold text-sm text-foreground">Transfer Leadership?</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Are you sure you want to transfer squad leadership to <strong className="text-foreground">{target.name}</strong>? You will become a regular squad member and surrender administrative powers.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onCancel}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={onConfirm}
                disabled={transferring}
                className="px-4 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 transition-colors"
              >
                {transferring ? 'Transferring…' : 'Confirm Transfer'}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
