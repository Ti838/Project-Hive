// Centralized brand defaults, live white-label store, and title splitting helpers.

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface BrandConfig {
  name: string;
  nameHighlight: string;
  shortName: string;
  tagline: string;
  dashboardBadge: string;
  description: string;
  version: string;
  organization: {
    name: string;
    tagline: string;
    url: string;
    logo: string;
  };
  assets: {
    logo: string;
    logoDark: string;
    logoLight: string;
    logoIcon: string;
    favicon: string;
    appleTouchIcon: string;
  };
  urls: {
    home: string;
    terms: string;
    privacy: string;
    support: string;
    adminLogin: string;
    adminPortal: string;
  };
}

export interface RemoteBrandingPayload {
  name?: string;
  nameHighlight?: string;
  shortName?: string;
  tagline?: string;
  dashboardBadge?: string;
  description?: string;
  logo?: string;
  favicon?: string;
  orgName?: string;
  orgTagline?: string;
  orgUrl?: string;
  orgLogo?: string;
}

export const BRAND_CONFIG: BrandConfig = {
  name: 'ProjectHive',
  nameHighlight: 'Hive',
  shortName: 'Hive',
  tagline: 'The University Collaboration Mesh',
  dashboardBadge: 'Engineering Grid',
  description:
    'The all-in-one university incubation platform connecting student developers, designers, and researchers with Discord-grade squads, LiveKit SFU calling, and cascading AI assistance.',
  version: '2.0.0',
  organization: {
    name: 'BITA',
    tagline: 'Building Ideas. Engineering the Future.',
    url: 'https://bita-studio.vercel.app/',
    logo: '/bita-logo.png',
  },
  assets: {
    logo: '/logo.png',
    logoDark: '/logo.png',
    logoLight: '/logo.png',
    logoIcon: '/logo.png',
    favicon: '/favicon.png',
    appleTouchIcon: '/logo.png',
  },
  urls: {
    home: '/',
    terms: '/terms',
    privacy: '/privacy',
    support: '/help',
    adminLogin: '/admin/login',
    adminPortal: '/admin',
  },
};

export function mergeRemoteBranding(payload?: RemoteBrandingPayload | null): BrandConfig {
  if (!payload || typeof payload !== 'object') return BRAND_CONFIG;
  const logo = payload.logo?.trim() || BRAND_CONFIG.assets.logo;
  const favicon = payload.favicon?.trim() || BRAND_CONFIG.assets.favicon;
  return {
    ...BRAND_CONFIG,
    name: payload.name?.trim() || BRAND_CONFIG.name,
    nameHighlight:
      typeof payload.nameHighlight === 'string'
        ? payload.nameHighlight.trim()
        : BRAND_CONFIG.nameHighlight,
    shortName: payload.shortName?.trim() || BRAND_CONFIG.shortName,
    tagline: payload.tagline?.trim() || BRAND_CONFIG.tagline,
    dashboardBadge:
      typeof payload.dashboardBadge === 'string'
        ? payload.dashboardBadge.trim()
        : BRAND_CONFIG.dashboardBadge,
    description: payload.description?.trim() || BRAND_CONFIG.description,
    organization: {
      name: payload.orgName?.trim() || BRAND_CONFIG.organization.name,
      tagline: payload.orgTagline?.trim() || BRAND_CONFIG.organization.tagline,
      url: payload.orgUrl?.trim() || BRAND_CONFIG.organization.url,
      logo: payload.orgLogo?.trim() || BRAND_CONFIG.organization.logo,
    },
    assets: {
      logo,
      logoDark: logo,
      logoLight: logo,
      logoIcon: logo,
      favicon,
      appleTouchIcon: logo,
    },
  };
}

export function splitBrandTitle(name: string, highlight: string): { prefix: string; highlight: string } {
  const cleanName = name?.trim() || BRAND_CONFIG.name;
  const cleanHighlight = highlight?.trim() || '';
  if (!cleanHighlight) return { prefix: cleanName, highlight: '' };

  const idx = cleanName.toLowerCase().lastIndexOf(cleanHighlight.toLowerCase());
  if (idx === -1) return { prefix: cleanName, highlight: '' };

  return {
    prefix: cleanName.slice(0, idx),
    highlight: cleanName.slice(idx, idx + cleanHighlight.length),
  };
}

function resolveApiBase(): string {
  if (process.env.NEXT_PUBLIC_API_URL) {
    return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined') {
    const { hostname } = window.location;
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      return 'http://localhost:5000/api';
    }
  }
  return 'https://projecthive-backend.onrender.com/api';
}

interface BrandStoreState {
  brand: BrandConfig;
  hasLoaded: boolean;
  applyRemoteBranding: (payload?: RemoteBrandingPayload | null) => void;
  fetchBranding: (force?: boolean) => Promise<void>;
  resetBranding: () => void;
}

export const useBrandStore = create<BrandStoreState>()(
  persist(
    (set, get) => ({
      brand: BRAND_CONFIG,
      hasLoaded: false,
      applyRemoteBranding: (payload) =>
        set({
          brand: mergeRemoteBranding(payload),
          hasLoaded: true,
        }),
      fetchBranding: async (force = false) => {
        if (!force && get().hasLoaded) return;
        try {
          const res = await fetch(`${resolveApiBase()}/branding`, { cache: 'no-store' });
          if (!res.ok) return;
          const data = (await res.json()) as { branding?: RemoteBrandingPayload };
          if (data?.branding) {
            set({
              brand: mergeRemoteBranding(data.branding),
              hasLoaded: true,
            });
          }
        } catch {
          // Keep defaults/persisted branding on transient network failure
        }
      },
      resetBranding: () => set({ brand: BRAND_CONFIG, hasLoaded: true }),
    }),
    {
      name: 'ph-brand-v1',
      partialize: (state) => ({ brand: state.brand }),
    }
  )
);
