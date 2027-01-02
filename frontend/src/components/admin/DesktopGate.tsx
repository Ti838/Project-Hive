'use client';

import React from 'react';
import Link from 'next/link';
import { Monitor, ArrowLeft } from 'lucide-react';

interface DesktopGateProps {
  children: React.ReactNode;
}

export function DesktopGate({ children }: DesktopGateProps) {
  return (
    <>
      <div className="md:hidden min-h-dvh w-full flex flex-col items-center justify-center bg-background text-foreground px-6 text-center">
        <div className="w-12 h-12 rounded-2xl border border-border bg-card flex items-center justify-center mb-5">
          <Monitor className="w-6 h-6 text-foreground" />
        </div>
        <h1 className="text-xl font-bold tracking-tight">Desktop Required</h1>
        <p className="mt-2 text-sm text-muted-foreground max-w-xs leading-relaxed">
          The ProjectHive Admin Console contains dense tables, security controls, and live telemetry designed for desktop and tablet screens.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-foreground text-background text-sm font-medium hover:opacity-90 transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Home</span>
        </Link>
      </div>
      <div className="hidden md:flex relative min-h-screen w-full flex-col bg-background text-foreground">
        {children}
      </div>
    </>
  );
}
