'use client';

// Settings tabs for notification preferences, appearance/theme, and help/support shortcuts.

import Link from 'next/link';
import { Moon, Sun, Monitor, GitBranch, Languages } from 'lucide-react';
import { HiveAIIcon } from '@/components/ai/HiveAIIcon';
import { BRAND_CONFIG } from '@/lib/brandConfig';
import { cn } from '@/lib/utils';

export function SettingsAiTab({
  hiveAiEnabled,
  setHiveAiEnabled,
}: {
  hiveAiEnabled: boolean;
  setHiveAiEnabled: (enabled: boolean) => void;
}) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/25 text-amber-500 flex items-center justify-center">
          <HiveAIIcon size={20} />
        </div>
        <div>
          <h2 className="font-bold text-base tracking-tight">Hive AI Preferences</h2>
          <p className="text-xs text-muted-foreground">Unified multimodal assistant for coding, project reviews, and collaboration</p>
        </div>
      </div>

      <div className="p-4 bg-muted/40 border border-border/60 rounded-2xl space-y-4">
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div className="space-y-1">
            <span className="font-semibold text-sm block text-foreground">Enable Hive AI Contextual Assistance</span>
            <span className="text-xs text-muted-foreground block leading-relaxed">
              When enabled, Hive AI contextual tools appear on demand inside Code Explorer, PR Reviews, Projects, and AI Studio without invasive floating popups.
            </span>
            <span className="text-[11px] text-amber-600 dark:text-amber-400 font-medium block pt-1">
              Note: Disabling Hive AI hides UI entry points but never deletes your past AI conversations or project data.
            </span>
          </div>
          <input
            type="checkbox"
            checked={hiveAiEnabled}
            onChange={(e) => setHiveAiEnabled(e.target.checked)}
            className="w-5 h-5 accent-amber-500 rounded cursor-pointer mt-1 shrink-0"
          />
        </label>

        <div className="pt-2 border-t border-border/40 flex items-center justify-between text-xs text-muted-foreground">
          <span>Status: <strong className={hiveAiEnabled ? 'text-green-500' : 'text-muted-foreground'}>{hiveAiEnabled ? 'Active & Ready' : 'Disabled'}</strong></span>
          <span>Shortcut: <kbd className="px-1.5 py-0.5 bg-muted rounded border border-border font-mono text-[10px]">Ctrl + J</kbd></span>
        </div>
      </div>
    </div>
  );
}

const LUNA_SOURCE_LANGUAGES = [
  { code: 'zh', name: 'Chinese (Mandarin)' },
  { code: 'en', name: 'English' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'de', name: 'German' },
  { code: 'fr', name: 'French' },
  { code: 'ru', name: 'Russian' },
  { code: 'es', name: 'Spanish' },
  { code: 'it', name: 'Italian' },
  { code: 'ms', name: 'Malay' },
  { code: 'yue', name: 'Cantonese' },
  { code: 'id', name: 'Indonesian' },
  { code: 'th', name: 'Thai' },
];

const LUNA_TARGET_LANGUAGES = [
  ...LUNA_SOURCE_LANGUAGES,
  { code: 'ar', name: 'Arabic' },
  { code: 'vi', name: 'Vietnamese' },
  { code: 'ur', name: 'Urdu' },
  { code: 'tr', name: 'Turkish' },
  { code: 'sw', name: 'Swahili' },
];

export function SettingsTranslationTab({
  enabled,
  sourceLanguage,
  targetLanguage,
  onToggle,
  onSourceLanguageChange,
  onTargetLanguageChange,
}: {
  enabled: boolean;
  sourceLanguage: string;
  targetLanguage: string;
  onToggle: (enabled: boolean) => void;
  onSourceLanguageChange: (language: string) => void;
  onTargetLanguageChange: (language: string) => void;
}) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-sky-500/10 border border-sky-500/25 text-sky-500 flex items-center justify-center">
          <Languages className="w-5 h-5" />
        </div>
        <div>
          <h2 className="font-bold text-base tracking-tight">Translation Preferences</h2>
          <p className="text-xs text-muted-foreground">Enable Luna on-demand translation for voice notes and calls.</p>
        </div>
      </div>

      <div className="p-4 bg-muted/40 border border-border/60 rounded-2xl space-y-5">
        <label className="flex items-start justify-between gap-4 cursor-pointer">
          <div className="space-y-1">
            <span className="font-semibold text-sm block text-foreground">Enable translation tools</span>
            <span className="text-xs text-muted-foreground block leading-relaxed">
              Audio is sent to Luna only after you press a voice-note Translate button or enable Live Translate during a call.
            </span>
          </div>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => onToggle(event.target.checked)}
            className="w-5 h-5 accent-sky-500 rounded cursor-pointer mt-1 shrink-0"
          />
        </label>

        <label className="block space-y-2">
          <span className="font-semibold text-sm block text-foreground">Voice-note and call source language</span>
          <select
            value={LUNA_SOURCE_LANGUAGES.some((language) => language.code === sourceLanguage) ? sourceLanguage : 'zh'}
            onChange={(event) => onSourceLanguageChange(event.target.value)}
            disabled={!enabled}
            className="w-full sm:max-w-xs h-10 px-3 rounded-xl bg-background border border-border text-sm disabled:opacity-50"
          >
            {LUNA_SOURCE_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code} disabled={language.code === targetLanguage}>{language.name}</option>
            ))}
          </select>
        </label>

        <label className="block space-y-2">
          <span className="font-semibold text-sm block text-foreground">Translate into</span>
          <select
            value={LUNA_TARGET_LANGUAGES.some((language) => language.code === targetLanguage) ? targetLanguage : 'en'}
            onChange={(event) => onTargetLanguageChange(event.target.value)}
            disabled={!enabled}
            className="w-full sm:max-w-xs h-10 px-3 rounded-xl bg-background border border-border text-sm disabled:opacity-50"
          >
            {LUNA_TARGET_LANGUAGES.map((language) => (
              <option key={language.code} value={language.code} disabled={language.code === sourceLanguage}>{language.name}</option>
            ))}
          </select>
        </label>

        <p className="text-[11px] leading-relaxed text-muted-foreground border-t border-border/50 pt-3">
          Luna currently does not support Bengali input or output. Voice-note audio is processed only after your button press; call audio only while Live Translate is on.
        </p>
      </div>
    </div>
  );
}

export function SettingsAppearanceTab({
  theme,
  resolvedTheme,
  onSelectTheme,
}: {
  theme: 'light' | 'dark' | 'system';
  resolvedTheme: 'light' | 'dark';
  onSelectTheme: (nextTheme: 'light' | 'dark' | 'system') => void;
}) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div>
        <h2 className="font-semibold text-base flex items-center gap-2">
          {resolvedTheme === 'dark' ? <Moon className="w-4 h-4 text-primary" /> : <Sun className="w-4 h-4 text-amber-500" />} Theme & Display
        </h2>
        <p className="text-xs text-muted-foreground mt-1">
          Customize how {BRAND_CONFIG.name} looks on your device. Choose light, dark, or sync automatically with your system settings.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onSelectTheme('light')}
          className={cn(
            'flex flex-col items-start p-4 rounded-2xl border text-left transition-all tap-press cursor-pointer relative overflow-hidden',
            theme === 'light'
              ? 'bg-primary/5 border-primary ring-2 ring-primary/20 shadow-sm'
              : 'bg-muted/30 border-border/70 hover:bg-muted/60 hover:border-border'
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 mb-3">
            <Sun className="w-5 h-5" />
          </div>
          <div className="flex items-center justify-between w-full">
            <span className="font-semibold text-sm text-foreground">Light</span>
            {theme === 'light' && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
          </div>
          <span className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Crisp daytime interface with high-contrast typography
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTheme('dark')}
          className={cn(
            'flex flex-col items-start p-4 rounded-2xl border text-left transition-all tap-press cursor-pointer relative overflow-hidden',
            theme === 'dark'
              ? 'bg-primary/5 border-primary ring-2 ring-primary/20 shadow-sm'
              : 'bg-muted/30 border-border/70 hover:bg-muted/60 hover:border-border'
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary mb-3">
            <Moon className="w-5 h-5" />
          </div>
          <div className="flex items-center justify-between w-full">
            <span className="font-semibold text-sm text-foreground">Dark</span>
            {theme === 'dark' && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
          </div>
          <span className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Obsidian zinc palette designed for comfortable focus
          </span>
        </button>

        <button
          type="button"
          onClick={() => onSelectTheme('system')}
          className={cn(
            'flex flex-col items-start p-4 rounded-2xl border text-left transition-all tap-press cursor-pointer relative overflow-hidden',
            theme === 'system'
              ? 'bg-primary/5 border-primary ring-2 ring-primary/20 shadow-sm'
              : 'bg-muted/30 border-border/70 hover:bg-muted/60 hover:border-border'
          )}
        >
          <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center text-muted-foreground mb-3">
            <Monitor className="w-5 h-5" />
          </div>
          <div className="flex items-center justify-between w-full">
            <span className="font-semibold text-sm text-foreground">Auto (System)</span>
            {theme === 'system' && <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />}
          </div>
          <span className="text-xs text-muted-foreground mt-1 leading-relaxed">
            Syncs dynamically with your OS & device appearance ({resolvedTheme})
          </span>
        </button>
      </div>
    </div>
  );
}

export function SettingsConnectedTab({ githubUrl }: { githubUrl: string }) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-4 shadow-xs">
      <h2 className="font-semibold text-base flex items-center gap-2">
        <GitBranch className="w-4 h-4" /> Connected Accounts & Integrations
      </h2>

      <div className="p-4 bg-muted/40 border border-border/60 rounded-xl flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-muted flex items-center justify-center border border-border">
            <GitBranch className="w-5 h-5 text-primary" />
          </div>
          <div>
            <p className="text-sm font-semibold">GitHub Integration</p>
            <p className="text-xs text-muted-foreground">{githubUrl || 'Connect your GitHub profile to showcase repos and PRs'}</p>
          </div>
        </div>
        <Link href="/projects" className="text-xs font-semibold text-primary hover:underline">
          Manage Projects
        </Link>
      </div>
    </div>
  );
}
