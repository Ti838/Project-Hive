'use client';

// Settings privacy tab: profile visibility controls and user data export trigger.

import { Globe, Download } from 'lucide-react';
import { cn } from '@/lib/utils';

interface SettingsPrivacyTabProps {
  isPublic: boolean;
  onTogglePublic: (checked: boolean) => void;
  lookingForSquads: boolean;
  onToggleLookingForSquads: (checked: boolean) => void;
  locationPrivacy: 'private' | 'campus' | 'city';
  onChangeLocationPrivacy: (val: 'private' | 'campus' | 'city') => void;
  exporting: boolean;
  onExportData: () => void;
}

export function SettingsPrivacyTab({
  isPublic,
  onTogglePublic,
  lookingForSquads,
  onToggleLookingForSquads,
  locationPrivacy,
  onChangeLocationPrivacy,
  exporting,
  onExportData,
}: SettingsPrivacyTabProps) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
      <div className="space-y-1">
        <h2 className="font-semibold text-base flex items-center gap-2">
          <Globe className="w-4 h-4 text-primary" /> Privacy & Social Visibility
        </h2>
        <p className="text-xs text-muted-foreground">Control how you appear across campus discovery and collaborative squads</p>
      </div>

      <div className="space-y-3">
        <label className="flex items-center justify-between p-4 bg-muted/40 rounded-2xl cursor-pointer hover:bg-muted/70 transition-colors border border-border/50">
          <div className="space-y-0.5">
            <span className="font-semibold text-sm block">Public Profile Discovery</span>
            <span className="text-xs text-muted-foreground block">Allow other students on campus to find your profile in Student Directory search</span>
          </div>
          <input
            type="checkbox"
            checked={isPublic}
            onChange={(e) => onTogglePublic(e.target.checked)}
            className="w-5 h-5 accent-primary rounded cursor-pointer shrink-0 ml-4"
          />
        </label>

        <label className="flex items-center justify-between p-4 bg-muted/40 rounded-2xl cursor-pointer hover:bg-muted/70 transition-colors border border-border/50">
          <div className="space-y-0.5">
            <span className="font-semibold text-sm block">Looking for Squads & Hackathons</span>
            <span className="text-xs text-muted-foreground block">Show a green &quot;Open to collaborate&quot; badge on your profile and social cards</span>
          </div>
          <input
            type="checkbox"
            checked={lookingForSquads}
            onChange={(e) => onToggleLookingForSquads(e.target.checked)}
            className="w-5 h-5 accent-emerald-500 rounded cursor-pointer shrink-0 ml-4"
          />
        </label>

        <div className="p-4 bg-muted/40 rounded-2xl border border-border/50 space-y-3">
          <div className="space-y-0.5">
            <span className="font-semibold text-sm flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary" /> Campus & Geographical Privacy
            </span>
            <span className="text-xs text-muted-foreground block">
              Choose the granularity of your location visible to potential teammates and project partners
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            {[
              { id: 'campus', title: '🎓 Campus Only', desc: 'Visible only to verified peers at your university' },
              { id: 'city', title: '🌍 City-Wide', desc: 'Discoverable by students across your metropolitan area' },
              { id: 'private', title: '🔒 Private', desc: 'Completely hide location from search and discovery' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLocationPrivacy(opt.id as 'campus' | 'city' | 'private')}
                className={cn(
                  'p-3 rounded-xl border text-left transition-all tap-press cursor-pointer',
                  locationPrivacy === opt.id
                    ? 'border-primary bg-primary/10 text-foreground font-semibold shadow-xs'
                    : 'border-border/60 bg-card hover:bg-muted/50 text-muted-foreground'
                )}
              >
                <div className="text-xs font-bold text-foreground mb-1">{opt.title}</div>
                <div className="text-[10px] leading-tight text-muted-foreground">{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="p-5 bg-primary/5 border border-primary/20 rounded-2xl space-y-3">
        <div className="flex items-center gap-2 text-primary font-bold text-sm">
          <Download className="w-4 h-4" /> Data Portability & Export
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          You can export a copy of your account profile, authored projects, and collaboration settings in JSON format at any time.
        </p>
        <button
          type="button"
          onClick={onExportData}
          disabled={exporting}
          className="flex items-center gap-2 px-4 py-2 bg-card hover:bg-muted border border-border text-foreground font-semibold text-xs rounded-xl shadow-xs tap-press transition-all cursor-pointer"
        >
          {exporting ? <div className="w-3.5 h-3.5 border-2 border-primary border-t-transparent rounded-full animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>Export My Data (JSON)</span>
        </button>
      </div>
    </div>
  );
}
