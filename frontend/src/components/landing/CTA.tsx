'use client';

import Link from 'next/link';
import { ArrowRight, CheckCircle2, ShieldCheck, Video } from 'lucide-react';

export function CTA() {
  return (
    <section className="relative w-full py-24 sm:py-32 flex items-center justify-center bg-background border-t border-border/60">
      <div className="relative z-10 max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 text-center flex flex-col items-center">
        <h2 className="text-3xl sm:text-5xl font-bold tracking-[-0.035em] text-foreground leading-[1.08] text-balance">
          Stop building alone.{' '}
          <span className="text-muted-foreground font-semibold">Ship with your squad.</span>
        </h2>

        <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-xl mx-auto leading-relaxed">
          Sign up with any email or Google, join a project team, manage tasks and docs in one workspace, and publish your completed build.
        </p>

        <div className="mt-9 flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <Link
            href="/register"
            className="w-full sm:w-auto h-11 px-7 rounded-full bg-foreground text-background font-medium text-sm flex items-center justify-center gap-2 hover:opacity-90 transition-opacity"
          >
            <span>Create Free Account</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            href="/showcase"
            className="w-full sm:w-auto h-11 px-7 rounded-full bg-background border border-border text-foreground font-medium text-sm flex items-center justify-center gap-2 hover:bg-muted transition-colors"
          >
            Browse Showcase
          </Link>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground pt-6 border-t border-border/60 w-full">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-foreground" /> Free for students
          </span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-foreground" /> Optional campus &amp; ID verification
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Video className="w-3.5 h-3.5 text-foreground" /> LiveKit WebRTC calling
          </span>
        </div>
      </div>
    </section>
  );
}
