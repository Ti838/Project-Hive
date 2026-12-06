'use client';

import React from 'react';
import Link from 'next/link';
import { useBrandStore } from '@/lib/brandConfig';
import { ArrowRight, Users, CheckCircle2, ShieldCheck, Cpu } from 'lucide-react';
import { HeroWorkspacePreview } from './HeroWorkspacePreview';

export function Hero() {
  const brand = useBrandStore((state) => state.brand);
  return (
    <section className="relative min-h-screen w-full flex flex-col items-center justify-start overflow-hidden pt-28 pb-20 px-4 sm:px-6 lg:px-8">
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[700px] sm:w-[900px] h-[500px] bg-gradient-to-tr from-indigo-600/20 via-purple-600/15 to-amber-500/15 blur-[120px] rounded-full opacity-70" />
        <div className="absolute top-1/2 right-10 w-[400px] h-[400px] bg-blue-600/10 blur-[100px] rounded-full" />
        <div className="absolute top-1/3 left-10 w-[400px] h-[400px] bg-amber-500/10 blur-[100px] rounded-full" />
      </div>

      <div
        className="absolute inset-0 pointer-events-none opacity-[0.03] dark:opacity-[0.07]"
        style={{
          backgroundImage: 'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
          backgroundSize: '32px 32px',
        }}
      />

      <div className="relative z-10 max-w-5xl mx-auto flex flex-col items-center text-center">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 backdrop-blur-md shadow-sm mb-6 transition-transform hover:scale-105 cursor-pointer">
          <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
          <span className="text-xs font-semibold text-primary tracking-wide">{brand.name} is Live</span>
          <span className="text-muted-foreground/60 text-xs">•</span>
          <span className="text-xs text-muted-foreground hidden sm:inline">{brand.tagline}</span>
          <ArrowRight className="w-3.5 h-3.5 text-primary" />
        </div>

        <h1 className="text-4xl sm:text-6xl md:text-7xl font-extrabold tracking-tight text-foreground leading-[1.08] text-balance max-w-4xl">
          Find Your Team. <br className="hidden sm:inline" />
          Build Your Capstone. <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-indigo-500 via-purple-500 to-amber-500 bg-clip-text text-transparent">
            Ship Your Future.
          </span>
        </h1>

        <p className="mt-6 text-base sm:text-xl text-muted-foreground font-normal max-w-2xl text-balance leading-relaxed">
          The all-in-one university incubation platform connecting student developers, designers, and researchers with squad workspaces, LiveKit SFU calling, and AI assistance.
        </p>

        <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-4 w-full sm:w-auto">
          <Link
            href="/register"
            className="group relative flex items-center justify-center gap-2 px-8 py-3.5 rounded-xl bg-primary text-primary-foreground font-semibold text-base transition-all duration-200 hover:shadow-[0_0_30px_-5px_rgba(99,102,241,0.5)] hover:scale-[1.02] w-full sm:w-auto"
          >
            <span>Get Started Free</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>

          <Link
            href="/teams"
            className="flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-secondary/80 hover:bg-secondary border border-border text-foreground font-medium text-base transition-all duration-200 hover:scale-[1.02] w-full sm:w-auto backdrop-blur-md"
          >
            <Users className="w-4 h-4 text-primary" />
            <span>Explore Squads</span>
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground/80 font-medium">
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" /> Free for university students
          </span>
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-indigo-500" /> Supabase PostgreSQL + RLS
          </span>
          <span className="flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-purple-500" /> Groq &amp; Gemini AI integration
          </span>
        </div>
      </div>

      <HeroWorkspacePreview />

      <div className="relative z-10 w-full max-w-5xl mt-12 sm:mt-16 mx-auto grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-4 text-center">
        <div className="p-3.5 sm:p-4 rounded-xl border border-border/60 bg-card/40 backdrop-blur-md">
          <div className="text-lg sm:text-2xl font-extrabold text-foreground">Supabase</div>
          <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 font-medium">35 RLS-Enabled Tables</div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-xl border border-border/60 bg-card/40 backdrop-blur-md">
          <div className="text-lg sm:text-2xl font-extrabold text-foreground">LiveKit SFU</div>
          <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 font-medium">Managed WebRTC Calling</div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-xl border border-border/60 bg-card/40 backdrop-blur-md">
          <div className="text-lg sm:text-2xl font-extrabold text-foreground">Socket.IO</div>
          <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 font-medium">Real-Time Messaging Hub</div>
        </div>
        <div className="p-3.5 sm:p-4 rounded-xl border border-border/60 bg-card/40 backdrop-blur-md">
          <div className="text-lg sm:text-2xl font-extrabold text-foreground">HiveMind AI</div>
          <div className="text-[11px] sm:text-xs text-muted-foreground mt-1 font-medium">Groq, Gemini &amp; OpenRouter</div>
        </div>
      </div>
    </section>
  );
}
