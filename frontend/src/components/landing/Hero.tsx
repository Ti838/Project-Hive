'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useBrandStore } from '@/lib/brandConfig';
import { ArrowRight, Users, ShieldCheck, Cpu, Layers } from 'lucide-react';
import { HeroWorkspacePreview } from './HeroWorkspacePreview';

interface LiveStats {
  users: number;
  teams: number;
  projects: number;
  universities: number;
}

export function Hero() {
  const brand = useBrandStore((state) => state.brand);
  const [stats, setStats] = useState<LiveStats | null>(null);

  useEffect(() => {
    const apiBase = (process.env.NEXT_PUBLIC_API_URL || '').replace(/\/+$/, '');
    if (!apiBase) return;
    const url = apiBase.endsWith('/api') ? `${apiBase}/stats` : `${apiBase}/api/stats`;
    let active = true;
    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (active && d?.ok) {
          setStats({
            users: Number(d.users) || 0,
            teams: Number(d.teams) || 0,
            projects: Number(d.projects) || 0,
            universities: Number(d.universities) || 0,
          });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  return (
    <section className="relative w-full flex flex-col items-center justify-start overflow-hidden pt-24 sm:pt-36 pb-16 sm:pb-20 px-4 sm:px-6 lg:px-8 border-b border-border/60">
      {/* Subtle architectural grid (Vercel-inspired, no rainbow blobs) */}
      <div
        className="absolute inset-0 pointer-events-none opacity-[0.35] dark:opacity-[0.18]"
        style={{
          backgroundImage:
            'linear-gradient(to right, var(--color-border) 1px, transparent 1px), linear-gradient(to bottom, var(--color-border) 1px, transparent 1px)',
          backgroundSize: '64px 64px',
          maskImage: 'radial-gradient(ellipse 75% 55% at 50% 0%, #000 50%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 75% 55% at 50% 0%, #000 50%, transparent 100%)',
        }}
      />

      <div className="relative z-10 max-w-4xl mx-auto flex flex-col items-center text-center">
        <Link
          href="/features"
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-background border border-border text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors mb-7"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          <span className="text-foreground font-semibold">{brand.name}</span>
          <span className="text-border">|</span>
          <span className="hidden sm:inline">Student Collaboration Infrastructure</span><span className="sm:hidden">Student Platform</span>
          <ArrowRight className="w-3 h-3" />
        </Link>

        <h1 className="text-[32px] sm:text-6xl lg:text-[68px] font-bold tracking-[-0.04em] text-foreground leading-[1.06] text-balance">
          Build university projects.{' '}
          <span className="text-muted-foreground font-semibold">Ship together.</span>
        </h1>

        <p className="mt-6 text-base sm:text-lg text-muted-foreground max-w-2xl text-balance leading-relaxed">
          One workspace for student teams to form squads, run Kanban sprints, share files, talk on LiveKit calls, plan with AI, and publish verified portfolios.
        </p>

        <div className="mt-9 flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto">
          <Link
            href="/register"
            className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-full bg-foreground text-background font-medium text-sm transition-opacity hover:opacity-90 w-full sm:w-auto"
          >
            <span>Start Building Free</span>
            <ArrowRight className="w-4 h-4" />
          </Link>

          <Link
            href="/projects"
            className="inline-flex items-center justify-center gap-2 h-11 px-7 rounded-full bg-background border border-border text-foreground font-medium text-sm transition-colors hover:bg-muted w-full sm:w-auto"
          >
            <Users className="w-4 h-4 text-muted-foreground" />
            <span>Explore Projects</span>
          </Link>
        </div>

        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-foreground" /> Any email or Google sign-in
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-foreground" /> Kanban, Docs, Files &amp; Calls
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-foreground" /> Groq &amp; Gemini AI Copilot
          </span>
        </div>
      </div>

      <div className="relative z-10 w-full mt-14">
        <HeroWorkspacePreview />
      </div>

      {/* Live platform metrics strip (falls back cleanly to verified stack capabilities) */}
      <div className="relative z-10 w-full max-w-5xl mt-14 mx-auto grid grid-cols-2 md:grid-cols-4 border border-border rounded-2xl overflow-hidden bg-card/60 divide-x divide-y md:divide-y-0 divide-border">
        {stats ? (
          <>
            <div className="p-5 text-center">
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">{stats.users}</div>
              <div className="text-xs text-muted-foreground mt-1">Registered Builders</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">{stats.projects}</div>
              <div className="text-xs text-muted-foreground mt-1">Public Projects</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">{stats.teams}</div>
              <div className="text-xs text-muted-foreground mt-1">Active Teams</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground tabular-nums">{stats.universities}</div>
              <div className="text-xs text-muted-foreground mt-1">Universities Represented</div>
            </div>
          </>
        ) : (
          <>
            <div className="p-5 text-center">
              <div className="text-base sm:text-lg font-semibold text-foreground">PostgreSQL + RLS</div>
              <div className="text-xs text-muted-foreground mt-1">Row-Level Security</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-base sm:text-lg font-semibold text-foreground">LiveKit SFU</div>
              <div className="text-xs text-muted-foreground mt-1">WebRTC Audio &amp; Video</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-base sm:text-lg font-semibold text-foreground">Socket.IO</div>
              <div className="text-xs text-muted-foreground mt-1">Real-Time Messaging</div>
            </div>
            <div className="p-5 text-center">
              <div className="text-base sm:text-lg font-semibold text-foreground">Multi-Model AI</div>
              <div className="text-xs text-muted-foreground mt-1">Groq, Gemini &amp; OpenRouter</div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
