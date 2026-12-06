'use client';

// Registration confirmation screen prompting email verification.

import { MailCheck, ArrowRight } from 'lucide-react';

interface RegisterVerificationPendingProps {
  registeredEmail: string;
  isResending: boolean;
  resendCooldown: number;
  resendMsg: string;
  onContinueToLogin: () => void;
  onResend: () => void;
}

export function RegisterVerificationPending({
  registeredEmail,
  isResending,
  resendCooldown,
  resendMsg,
  onContinueToLogin,
  onResend,
}: RegisterVerificationPendingProps) {
  return (
    <div className="w-full max-w-lg bg-card border border-border rounded-3xl p-6 sm:p-10 shadow-2xl backdrop-blur-2xl text-center space-y-6 animate-in fade-in zoom-in-95 duration-200">
      <div className="w-16 h-16 rounded-2xl bg-primary/15 border border-primary/30 flex items-center justify-center mx-auto text-primary shadow-inner">
        <MailCheck className="w-8 h-8" />
      </div>

      <div className="space-y-2">
        <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary border border-primary/30 text-xs font-semibold">
          Verification Dispatched
        </span>
        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
          Check your university inbox
        </h2>
        <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed max-w-sm mx-auto">
          We sent an activation link to:
        </p>
        <div className="p-2.5 rounded-xl bg-muted/40 border border-border text-xs font-mono text-primary font-bold inline-block">
          {registeredEmail}
        </div>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">
        Click the link inside the email to activate your account and join your squads, project wikis, and LiveKit meetings.
      </p>

      <div className="pt-2 space-y-3">
        <button
          type="button"
          onClick={onContinueToLogin}
          className="w-full h-11 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm transition-all flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-primary/20 glow-primary"
        >
          <span>Continue to Sign In</span>
          <ArrowRight className="w-4 h-4" />
        </button>

        <div>
          <button
            type="button"
            onClick={onResend}
            disabled={resendCooldown > 0 || isResending}
            className="text-xs text-muted-foreground hover:text-primary transition-colors font-medium cursor-pointer"
          >
            {isResending ? 'Sending...' : resendCooldown > 0 ? `Resend email in ${resendCooldown}s` : 'Didn’t receive the email? Resend link'}
          </button>
          {resendMsg && <p className="text-[11px] text-emerald-500 dark:text-emerald-400 mt-1">{resendMsg}</p>}
        </div>
      </div>
    </div>
  );
}
