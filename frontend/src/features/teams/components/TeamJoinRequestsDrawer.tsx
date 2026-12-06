'use client';

// Team join requests modal/drawer: lets squad leaders approve or decline pending applicants.

import { motion, AnimatePresence } from 'framer-motion';
import { Users, X, UserCheck } from 'lucide-react';
import { getInitials, getAvatarColor, timeAgo } from '@/lib/utils';

interface TeamJoinRequestsDrawerProps {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  joinRequests: any[];
  onRespond: (requestId: string, action: 'accept' | 'reject') => void;
}

export function TeamJoinRequestsDrawer({
  open,
  onClose,
  loading,
  joinRequests,
  onRespond,
}: TeamJoinRequestsDrawerProps) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 overflow-hidden bg-background/60 backdrop-blur-xs flex justify-end">
          <motion.div
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="w-full max-w-md bg-card border-l border-border h-full flex flex-col shadow-2xl"
          >
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold">Applicant Queue ({joinRequests.length})</h3>
              </div>
              <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-3">
              {loading ? (
                <p className="text-center text-xs text-muted-foreground py-8">Loading applicant profiles…</p>
              ) : joinRequests.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground space-y-2">
                  <UserCheck className="w-8 h-8 mx-auto opacity-40 text-primary" />
                  <p className="text-xs font-semibold">No pending requests</p>
                  <p className="text-[11px]">When students apply to your squad, their pitch will appear here.</p>
                </div>
              ) : (
                joinRequests.map((req) => {
                  const applicant = req.users;
                  return (
                    <div key={req.id} className="p-4 rounded-2xl border border-border bg-muted/20 flex flex-col gap-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-white text-xs font-bold shrink-0"
                            style={{ backgroundColor: applicant?.avatar_color || getAvatarColor(applicant?.id || 'x') }}
                          >
                            {getInitials(`${applicant?.first_name || ''} ${applicant?.last_name || ''}`)}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-xs">
                              {applicant?.first_name} {applicant?.last_name}
                            </p>
                            <p className="text-[10px] text-muted-foreground truncate">
                              {applicant?.university || applicant?.email}
                            </p>
                          </div>
                        </div>
                        <span className="text-[10px] text-muted-foreground shrink-0">{timeAgo(req.created_at)}</span>
                      </div>

                      {req.message && (
                        <p className="text-xs text-foreground bg-card border border-border/60 p-2.5 rounded-xl italic">
                          &quot;{req.message}&quot;
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/40">
                        <button
                          onClick={() => onRespond(req.id, 'reject')}
                          className="px-3 py-1.5 rounded-xl border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-semibold transition-colors"
                        >
                          Decline
                        </button>
                        <button
                          onClick={() => onRespond(req.id, 'accept')}
                          className="px-4 py-1.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-colors shadow-xs"
                        >
                          Accept
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
