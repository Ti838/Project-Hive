'use client';

// Settings profile tab: edits bio, university, skills, social links, and availability.

import { User as UserIcon, Save, Check } from 'lucide-react';

interface SettingsProfileTabProps {
  firstName: string;
  setFirstName: (v: string) => void;
  lastName: string;
  setLastName: (v: string) => void;
  bio: string;
  setBio: (v: string) => void;
  university: string;
  setUniversity: (v: string) => void;
  major: string;
  setMajor: (v: string) => void;
  githubUrl: string;
  setGithubUrl: (v: string) => void;
  linkedinUrl: string;
  setLinkedinUrl: (v: string) => void;
  portfolioUrl: string;
  setPortfolioUrl: (v: string) => void;
  saving: boolean;
  saved: boolean;
  onSave: () => void;
}

export function SettingsProfileTab({
  firstName,
  setFirstName,
  lastName,
  setLastName,
  bio,
  setBio,
  university,
  setUniversity,
  major,
  setMajor,
  githubUrl,
  setGithubUrl,
  linkedinUrl,
  setLinkedinUrl,
  portfolioUrl,
  setPortfolioUrl,
  saving,
  saved,
  onSave,
}: SettingsProfileTabProps) {
  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs">
      <h2 className="font-semibold text-base flex items-center gap-2">
        <UserIcon className="w-4 h-4 text-primary" /> Profile Details
      </h2>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">First Name</label>
          <input
            type="text"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Last Name</label>
          <input
            type="text"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground">Bio / About Me</label>
        <textarea
          rows={3}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell others what you're building or researching..."
          className="w-full p-3 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none resize-none"
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">University / Institute</label>
          <input
            type="text"
            value={university}
            onChange={(e) => setUniversity(e.target.value)}
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Department / Major</label>
          <input
            type="text"
            value={major}
            onChange={(e) => setMajor(e.target.value)}
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="grid sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">GitHub URL</label>
          <input
            type="url"
            value={githubUrl}
            onChange={(e) => setGithubUrl(e.target.value)}
            placeholder="https://github.com/..."
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">LinkedIn URL</label>
          <input
            type="url"
            value={linkedinUrl}
            onChange={(e) => setLinkedinUrl(e.target.value)}
            placeholder="https://linkedin.com/in/..."
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">Portfolio URL</label>
          <input
            type="url"
            value={portfolioUrl}
            onChange={(e) => setPortfolioUrl(e.target.value)}
            placeholder="https://..."
            className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      <div className="pt-2 flex justify-end">
        <button
          onClick={onSave}
          disabled={saving}
          className="flex items-center gap-2 px-6 py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:bg-primary/90 tap-press transition-all shadow-xs disabled:opacity-50 cursor-pointer"
        >
          {saving ? (
            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
          ) : saved ? (
            <Check className="w-4 h-4 text-white" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          <span>{saved ? 'Profile Saved!' : 'Save Profile Changes'}</span>
        </button>
      </div>
    </div>
  );
}
