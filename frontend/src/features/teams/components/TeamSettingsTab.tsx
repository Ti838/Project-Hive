'use client';

// Team workspace settings tab: edit squad metadata, open status, transfer leader, or disband.

import { X, ShieldAlert, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TeamSettingsTabProps {
  isOpenHiring: boolean;
  setIsOpenHiring: (value: boolean) => void;
  editDescription: string;
  setEditDescription: (value: string) => void;
  tagInput: string;
  setTagInput: (value: string) => void;
  tags: string[];
  onAddTag: () => void;
  onRemoveTag: (tag: string) => void;
  onSaveSettings: () => void;
  savingSettings: boolean;
  onDeleteTeam: () => void;
}

export function TeamSettingsTab({
  isOpenHiring,
  setIsOpenHiring,
  editDescription,
  setEditDescription,
  tagInput,
  setTagInput,
  tags,
  onAddTag,
  onRemoveTag,
  onSaveSettings,
  savingSettings,
  onDeleteTeam,
}: TeamSettingsTabProps) {
  return (
    <div className="bg-card border border-border rounded-2xl p-6 space-y-6 max-w-2xl shadow-xs">
      <div>
        <h2 className="text-base font-bold">Squad Recruitment & Mission Settings</h2>
        <p className="text-xs text-muted-foreground">Manage hiring availability, mission tags, and lifecycle</p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 rounded-xl bg-muted/30 border border-border">
          <div>
            <p className="text-xs font-bold text-foreground">Recruitment Status</p>
            <p className="text-[11px] text-muted-foreground">When open, other students can discover your squad and apply.</p>
          </div>
          <button
            type="button"
            onClick={() => setIsOpenHiring(!isOpenHiring)}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors',
              isOpenHiring
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                : 'bg-muted text-muted-foreground border border-border'
            )}
          >
            {isOpenHiring ? '🟢 Actively Recruiting' : '🔴 Closed'}
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Mission Statement</label>
          <textarea
            rows={3}
            value={editDescription}
            onChange={(e) => setEditDescription(e.target.value)}
            className="w-full text-xs bg-muted/50 rounded-xl p-3 border border-border focus:border-primary focus:outline-none"
            placeholder="What is your squad building?"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Skill Tags</label>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagInput}
              onChange={(e) => setTagInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), onAddTag())}
              placeholder="e.g. React, Next.js, Python"
              className="flex-1 text-xs bg-muted/50 rounded-xl px-3 py-2 border border-border focus:border-primary focus:outline-none"
            />
            <button
              type="button"
              onClick={onAddTag}
              className="px-3 py-2 bg-secondary text-secondary-foreground text-xs font-semibold rounded-xl"
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 pt-1">
            {tags.map((t) => (
              <span key={t} className="text-xs bg-muted px-2.5 py-1 rounded-lg flex items-center gap-1">
                #{t}
                <button type="button" onClick={() => onRemoveTag(t)} className="hover:text-destructive">
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onSaveSettings}
          disabled={savingSettings}
          className="px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl hover:bg-primary/90 transition-colors"
        >
          {savingSettings ? 'Saving…' : 'Save Changes'}
        </button>
      </div>

      <div className="border-t border-border pt-6 space-y-3">
        <h3 className="text-xs font-bold uppercase text-destructive tracking-wider flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4" /> Danger Zone
        </h3>
        <p className="text-xs text-muted-foreground">Permanently disband this squad and remove all membership records.</p>
        <button
          type="button"
          onClick={onDeleteTeam}
          className="px-4 py-2 bg-destructive/10 text-destructive text-xs font-semibold rounded-xl hover:bg-destructive/20 transition-colors flex items-center gap-1.5"
        >
          <Trash2 className="w-3.5 h-3.5" /> Delete Squad
        </button>
      </div>
    </div>
  );
}
