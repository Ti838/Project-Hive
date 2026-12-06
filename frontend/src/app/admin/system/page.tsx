'use client';

import React, { useState, useEffect } from 'react';
import {
  Sliders,
  RefreshCw,
  Trash2,
  Palette,
  Upload,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useSocket } from '@/hooks/useSocket';
import { SystemFlags } from '@/types';
import { BRAND_CONFIG, useBrandStore, type RemoteBrandingPayload } from '@/lib/brandConfig';
import { BrandLogo } from '@/components/brand';
import { cn } from '@/lib/utils';

const DEFAULT_FORM_BRANDING: RemoteBrandingPayload = {
  name: BRAND_CONFIG.name,
  nameHighlight: BRAND_CONFIG.nameHighlight,
  shortName: BRAND_CONFIG.shortName,
  tagline: BRAND_CONFIG.tagline,
  dashboardBadge: BRAND_CONFIG.dashboardBadge,
  description: BRAND_CONFIG.description,
  logo: BRAND_CONFIG.assets.logo,
  orgName: BRAND_CONFIG.organization.name,
  orgTagline: BRAND_CONFIG.organization.tagline,
  orgUrl: BRAND_CONFIG.organization.url,
  orgLogo: BRAND_CONFIG.organization.logo,
};

export default function AdminSystemPage() {
  const applyRemoteBranding = useBrandStore((state) => state.applyRemoteBranding);
  const [flags, setFlags] = useState<SystemFlags>({
    maintenanceMode: false,
    registrationEnabled: true,
    emailVerification: false,
    allowPublicProjects: true,
    rateLimitStrict: false,
    aiReviewEnabled: true,
  });
  const [brandingForm, setBrandingForm] = useState<RemoteBrandingPayload>(DEFAULT_FORM_BRANDING);
  const [savingBranding, setSavingBranding] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingFlag, setSavingFlag] = useState<string | null>(null);
  const [cachePurging, setCachePurging] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const fetchSystemData = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      const [flagsRes, brandingRes] = await Promise.all([
        api.admin.getSystemFlags().catch(() => ({ flags: null })),
        api.admin.getBranding().catch(() => ({ ok: false, branding: null })),
      ]);

      const rawFlags = (flagsRes as { flags?: SystemFlags } & Partial<SystemFlags>)?.flags || (flagsRes as Partial<SystemFlags>);
      if (rawFlags && typeof rawFlags.registrationEnabled === 'boolean') {
        setFlags(rawFlags as SystemFlags);
      }
      if (brandingRes?.branding) {
        setBrandingForm({ ...DEFAULT_FORM_BRANDING, ...brandingRes.branding });
        applyRemoteBranding(brandingRes.branding);
      }
    } catch (err) {
      console.error('Failed to load system settings', err);
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useSocket({
    onAdminReload: ({ section }) => {
      if (!section || section === 'flags' || section === 'branding') {
        fetchSystemData(true);
      }
    },
  });

  useEffect(() => {
    fetchSystemData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleLogoFile = (field: 'logo' | 'orgLogo', file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/') || file.type === 'image/svg+xml') {
      setNotice('Please select a PNG, JPG, WebP, or GIF image.');
      return;
    }
    if (file.size > 1_500_000) {
      setNotice('Logo image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setBrandingForm((prev) => ({ ...prev, [field]: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranding = async (payload: RemoteBrandingPayload = brandingForm) => {
    try {
      setSavingBranding(true);
      const res = await api.admin.updateBranding(payload);
      if (res?.branding) {
        setBrandingForm({ ...DEFAULT_FORM_BRANDING, ...res.branding });
        applyRemoteBranding(res.branding);
        setNotice('Platform branding and logos updated live across all views.');
        setTimeout(() => setNotice(null), 4000);
      }
    } catch (err) {
      console.error('Failed to update branding', err);
      setNotice('Failed to save branding changes.');
    } finally {
      setSavingBranding(false);
    }
  };

  const handleToggle = async (key: keyof SystemFlags) => {
    try {
      setSavingFlag(key);
      const nextVal = !flags[key];
      const updated = { ...flags, [key]: nextVal };
      setFlags(updated);

      await api.admin.updateFlags({ [key]: nextVal });
      setNotice(`Updated ${key} to ${nextVal ? 'ENABLED' : 'DISABLED'}`);
      setTimeout(() => setNotice(null), 3000);
    } catch (err) {
      console.error('Failed to update flag', err);
      // Revert
      setFlags((prev) => ({ ...prev, [key]: !prev[key] }));
    } finally {
      setSavingFlag(null);
    }
  };

  const handlePurgeCache = async () => {
    try {
      setCachePurging(true);
      const res = await api.admin.purgeCache();
      setNotice(res?.message || 'Application and edge caches flushed successfully.');
      setTimeout(() => setNotice(null), 3500);
    } catch (err: any) {
      setNotice(err?.message || 'Failed to purge server caches.');
    } finally {
      setCachePurging(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* ─── Header ────────────────────────────────────────────────────── */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-card border border-border shadow-xs">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
            <Sliders className="w-5 h-5 text-primary" />
            Global Platform Configuration & System Flags
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Configure system-wide feature flags, toggle campus registration, adjust API thresholds, and purge edge caches.
          </p>
        </div>

        <button
          onClick={() => fetchSystemData()}
          className="px-3.5 py-2 rounded-xl bg-card hover:bg-muted border border-input text-xs font-medium text-foreground flex items-center gap-1.5 transition-colors cursor-pointer self-start md:self-auto"
        >
          <RefreshCw className={cn('w-3.5 h-3.5 text-primary', loading && 'animate-spin')} />
          <span>Refresh</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-semibold flex items-center justify-between shadow-xs">
          <span>{notice}</span>
          <button onClick={() => setNotice(null)} className="text-primary hover:opacity-80 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* ─── Platform Feature Flags Matrix ─────────────────────────────── */}
      <div className="grid md:grid-cols-2 gap-4">
        {/* Registration */}
        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">New Student Registration</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              When disabled, public sign-ups are halted. Existing users can still authenticate normally.
            </p>
            <span className={cn('inline-block text-[10px] font-mono font-bold mt-2 px-2 py-0.5 rounded-full border', flags.registrationEnabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 'bg-rose-500/15 text-rose-500 border-rose-500/30')}>
              {flags.registrationEnabled ? 'OPEN' : 'LOCKED'}
            </span>
          </div>
          <button
            onClick={() => handleToggle('registrationEnabled')}
            disabled={savingFlag === 'registrationEnabled'}
            className={cn(
              'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 mt-1',
              flags.registrationEnabled ? 'bg-primary' : 'bg-muted'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-xs',
                flags.registrationEnabled ? 'left-6' : 'left-0.5'
              )}
            />
          </button>
        </div>

        {/* Maintenance Mode */}
        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">Maintenance Mode Kill-Switch</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Diverts all standard traffic to 503 maintenance page. Only admins with valid tokens can enter.
            </p>
            <span className={cn('inline-block text-[10px] font-mono font-bold mt-2 px-2 py-0.5 rounded-full border', flags.maintenanceMode ? 'bg-rose-500/15 text-rose-500 border-rose-500/30' : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30')}>
              {flags.maintenanceMode ? 'ACTIVE (BLOCKING)' : 'INACTIVE (LIVE)'}
            </span>
          </div>
          <button
            onClick={() => handleToggle('maintenanceMode')}
            disabled={savingFlag === 'maintenanceMode'}
            className={cn(
              'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 mt-1',
              flags.maintenanceMode ? 'bg-rose-600' : 'bg-muted'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-xs',
                flags.maintenanceMode ? 'left-6' : 'left-0.5'
              )}
            />
          </button>
        </div>

        {/* AI Code Review */}
        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">HiveMind Multimodal AI Engine</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Enables Groq Llama 3.3 70B & Google Gemini code architecture review copilot.
            </p>
            <span className={cn('inline-block text-[10px] font-mono font-bold mt-2 px-2 py-0.5 rounded-full border', flags.aiReviewEnabled ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 'bg-muted text-muted-foreground border-border')}>
              {flags.aiReviewEnabled ? 'ACTIVE CASCADE' : 'DISABLED'}
            </span>
          </div>
          <button
            onClick={() => handleToggle('aiReviewEnabled')}
            disabled={savingFlag === 'aiReviewEnabled'}
            className={cn(
              'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 mt-1',
              flags.aiReviewEnabled ? 'bg-primary' : 'bg-muted'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-xs',
                flags.aiReviewEnabled ? 'left-6' : 'left-0.5'
              )}
            />
          </button>
        </div>

        {/* Public Project Showcase */}
        <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-foreground">Public Project Showcase</h3>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Allows verified campus teams to publish projects to the public discovery feed.
            </p>
            <span className={cn('inline-block text-[10px] font-mono font-bold mt-2 px-2 py-0.5 rounded-full border', flags.allowPublicProjects ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30' : 'bg-muted text-muted-foreground border-border')}>
              {flags.allowPublicProjects ? 'ENABLED' : 'DISABLED'}
            </span>
          </div>
          <button
            onClick={() => handleToggle('allowPublicProjects')}
            disabled={savingFlag === 'allowPublicProjects'}
            className={cn(
              'w-12 h-6 rounded-full transition-colors relative cursor-pointer shrink-0 mt-1',
              flags.allowPublicProjects ? 'bg-primary' : 'bg-muted'
            )}
          >
            <span
              className={cn(
                'absolute top-0.5 w-5 h-5 rounded-full bg-white transition-transform shadow-xs',
                flags.allowPublicProjects ? 'left-6' : 'left-0.5'
              )}
            />
          </button>
        </div>
      </div>

      {/* ─── White-Label Branding & Logo Customization ─────────────────── */}
      <div className="p-5 sm:p-6 rounded-2xl bg-card border border-border shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-4">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-foreground flex items-center gap-2">
              <Palette className="w-4 h-4 text-primary" />
              White-Label Branding &amp; Custom Logos
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Customize platform name, logo, dashboard workspace badge, and parent organization details globally without code changes.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleSaveBranding(DEFAULT_FORM_BRANDING)}
              disabled={savingBranding}
              className="px-3 py-2 rounded-xl border border-input bg-card hover:bg-muted text-xs font-semibold text-foreground flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={() => handleSaveBranding(brandingForm)}
              disabled={savingBranding}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingBranding ? 'Saving...' : 'Save Branding'}</span>
            </button>
          </div>
        </div>

        {/* Live Preview Strip */}
        <div className="p-4 rounded-xl bg-muted/40 border border-border flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <BrandLogo variant="full" size="md" subtext={brandingForm.tagline} />
            <div className="h-6 w-px bg-border hidden sm:block" />
            <BrandLogo variant="org" size="sm" withText subtext={brandingForm.orgTagline} />
          </div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-card border border-border text-primary text-xs font-bold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-primary" />
            <span>
              {brandingForm.dashboardBadge
                ? `${brandingForm.name || BRAND_CONFIG.name} · ${brandingForm.dashboardBadge}`
                : brandingForm.name || BRAND_CONFIG.name}
            </span>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Platform Name</label>
            <input
              type="text"
              value={brandingForm.name || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="ProjectHive"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Highlighted Word</label>
            <input
              type="text"
              value={brandingForm.nameHighlight || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, nameHighlight: e.target.value }))}
              placeholder="Hive"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Dashboard Workspace Badge</label>
            <input
              type="text"
              value={brandingForm.dashboardBadge || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, dashboardBadge: e.target.value }))}
              placeholder="Engineering Grid"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-xs font-semibold text-foreground mb-1">Platform Tagline</label>
            <input
              type="text"
              value={brandingForm.tagline || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, tagline: e.target.value }))}
              placeholder="The University Collaboration Mesh"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-foreground mb-1">Platform Logo URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={brandingForm.logo || ''}
                onChange={(e) => setBrandingForm((p) => ({ ...p, logo: e.target.value }))}
                placeholder="/logo.png or https://..."
                className="flex-1 h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
              />
              <label className="px-3 h-9 rounded-xl border border-input bg-card hover:bg-muted text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5 text-primary" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => handleLogoFile('logo', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Organization Name</label>
            <input
              type="text"
              value={brandingForm.orgName || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, orgName: e.target.value }))}
              placeholder="BITA"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-foreground mb-1">Organization Logo URL</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={brandingForm.orgLogo || ''}
                onChange={(e) => setBrandingForm((p) => ({ ...p, orgLogo: e.target.value }))}
                placeholder="/bita-logo.png or https://..."
                className="flex-1 h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
              />
              <label className="px-3 h-9 rounded-xl border border-input bg-card hover:bg-muted text-xs font-semibold text-foreground flex items-center gap-1.5 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5 text-primary" />
                <span>Upload</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => handleLogoFile('orgLogo', e.target.files?.[0])}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">Organization URL</label>
            <input
              type="url"
              value={brandingForm.orgUrl || ''}
              onChange={(e) => setBrandingForm((p) => ({ ...p, orgUrl: e.target.value }))}
              placeholder="https://bita-studio.vercel.app/"
              className="w-full h-9 px-3 bg-muted/40 border border-input focus:border-primary rounded-xl text-xs text-foreground focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* ─── Cache Management & System Flush ───────────────────────────── */}
      <div className="p-5 rounded-2xl bg-card border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-primary" />
            Edge Cache Flush & State Invalidation
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Purges active in-memory Redis caches, Cloudflare edge HTML caches, and resets socket room states.
          </p>
        </div>

        <button
          onClick={handlePurgeCache}
          disabled={cachePurging}
          className="px-4 py-2.5 rounded-xl border border-input bg-card hover:bg-muted text-foreground text-xs font-semibold transition-colors flex items-center gap-2 shrink-0 cursor-pointer"
        >
          <RefreshCw className={cn('w-3.5 h-3.5 text-primary', cachePurging && 'animate-spin')} />
          <span>{cachePurging ? 'Flushing Caches...' : 'Purge All Caches'}</span>
        </button>
      </div>
    </div>
  );
}
