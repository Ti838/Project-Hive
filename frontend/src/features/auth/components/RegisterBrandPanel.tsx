'use client';

// Register left-column brand pitch and feature highlights.

import { School, GraduationCap, Check } from 'lucide-react';
import { getInitials } from '@/lib/utils';
import { BrandLogo } from '@/components/brand';
import { useBrandStore } from '@/lib/brandConfig';

interface RegisterBrandPanelProps {
  firstName: string;
  lastName: string;
  university: string;
}

export function RegisterBrandPanel({ firstName, lastName, university }: RegisterBrandPanelProps) {
  const brand = useBrandStore((state) => state.brand);
  return (
    <div className="h-full flex flex-col justify-between p-4 xl:p-5 rounded-2xl bg-gradient-to-br from-primary/10 via-card to-background border border-primary/20 relative overflow-hidden">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <BrandLogo variant="full" size="sm" subtext="Campus Mesh" />
          <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 dark:text-emerald-400 text-[10px] font-semibold">
            Free Student Tier
          </span>
        </div>

        <div className="p-3 rounded-2xl bg-muted/40 border border-primary/30 shadow-md space-y-2 relative overflow-hidden">
          <div className="flex items-center justify-between border-b border-border pb-1.5">
            <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground font-bold flex items-center gap-1.5">
              <GraduationCap className="w-3.5 h-3.5 text-primary" />
              Student Identity Pass
            </span>
            <span className="text-[10px] font-bold text-emerald-500 dark:text-emerald-400 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              NEW MEMBER
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary to-amber-600 flex items-center justify-center font-bold text-primary-foreground text-xs shadow-md shrink-0">
              {getInitials(`${firstName} ${lastName}`) || 'PH'}
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="text-xs sm:text-sm font-bold text-foreground truncate">
                {firstName || lastName ? `${firstName} ${lastName}`.trim() : 'Your Student Name'}
              </h4>
              <p className="text-[11px] text-primary/90 truncate flex items-center gap-1 mt-0.5">
                <School className="w-3 h-3 shrink-0" />
                <span>{university || 'Your University / Campus'}</span>
              </p>
            </div>
          </div>

          <div className="pt-1 border-t border-border flex items-center justify-between text-[10px] font-mono text-muted-foreground">
            <span>ID: VERIFIED-ACADEMIC</span>
            <span className="text-emerald-500 dark:text-emerald-400">STATUS: ACTIVE</span>
          </div>
        </div>

        <div className="space-y-1 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-muted/50">
            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Recruit teammates from university campuses</span>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-muted/50">
            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>LiveKit SFU video rooms with screen sharing</span>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-muted/50">
            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Groq &amp; Gemini AI project copilot</span>
          </div>
          <div className="flex items-center gap-2 px-2.5 py-1 rounded-lg bg-muted/50">
            <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
            <span>Dedicated squad workspaces and sprint tracking</span>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-border text-xs text-muted-foreground flex items-center justify-between">
        <span>Free for students</span>
        <span className="text-primary font-semibold">{brand.name}</span>
      </div>
    </div>
  );
}
