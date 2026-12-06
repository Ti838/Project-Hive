'use client';

// Settings sessions tab: lists active devices and revokes other browser sessions.

import { Laptop, Smartphone, Monitor, LogOut } from 'lucide-react';
import { cn } from '@/lib/utils';
import { BRAND_CONFIG } from '@/lib/brandConfig';

interface SettingsSessionsTabProps {
  sessions: any[];
  loadingSessions: boolean;
  onRevokeSession: (sessionId: string) => void;
  onRevokeOtherSessions: () => void;
}

export function SettingsSessionsTab({
  sessions,
  loadingSessions,
  onRevokeSession,
  onRevokeOtherSessions,
}: SettingsSessionsTabProps) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-semibold text-base flex items-center gap-2">
            <Laptop className="w-4 h-4 text-primary" /> Active Login Sessions
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">Devices currently authenticated with your {BRAND_CONFIG.name} account</p>
        </div>

        {sessions.length > 1 && (
          <button
            type="button"
            onClick={onRevokeOtherSessions}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-destructive/10 hover:bg-destructive/20 text-destructive text-xs font-semibold rounded-xl tap-press transition-all self-start sm:self-auto cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Log out of all other sessions
          </button>
        )}
      </div>

      {loadingSessions ? (
        <div className="py-12 text-center text-muted-foreground space-y-2">
          <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs">Querying authenticated hardware sessions...</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="py-8 text-center text-muted-foreground text-xs">
          No other active sessions detected.
        </div>
      ) : (
        <div className="divide-y divide-border/50 border border-border/60 rounded-2xl overflow-hidden bg-card">
          {sessions.map((sess) => {
            const deviceName = sess.device_model || sess.device || 'Active Device';
            const browserName = sess.browser_name ? `${sess.browser_name} (${sess.os_name || 'OS'})` : (sess.browser || 'Browser');
            const ipDisplay = sess.ip_address || sess.ip || '127.0.0.1';
            const locDisplay = sess.city ? ` · ${sess.city}, ${sess.country || ''}` : '';
            const isCurr = Boolean(sess.is_current || sess.isCurrent);
            const isMobile = (sess.device_category === 'mobile') || deviceName.includes('iPhone') || deviceName.includes('Mobile');

            return (
              <div key={sess.id} className="p-4 flex items-center justify-between gap-4 hover:bg-muted/30 transition-colors">
                <div className="flex items-center gap-3.5">
                  <div className={cn(
                    'w-10 h-10 rounded-xl flex items-center justify-center border',
                    isCurr ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-muted/70 border-border text-muted-foreground'
                  )}>
                    {isMobile ? (
                      <Smartphone className="w-5 h-5" />
                    ) : (
                      <Monitor className="w-5 h-5" />
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-foreground">{deviceName}</span>
                      {isCurr && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                          Current Device
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {browserName} · IP: {ipDisplay}{locDisplay}
                    </p>
                  </div>
                </div>

                {!isCurr && (
                  <button
                    type="button"
                    onClick={() => onRevokeSession(sess.id)}
                    className="text-xs text-muted-foreground hover:text-destructive font-medium px-2.5 py-1 rounded-lg hover:bg-destructive/10 transition-colors cursor-pointer"
                  >
                    Revoke
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
