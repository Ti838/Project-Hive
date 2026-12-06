'use client';

// People directory filter toolbar: search input, university/skill dropdowns, and availability toggle.

import { Search, X, Filter, RotateCcw, GraduationCap, Building2 } from 'lucide-react';
import { cn } from '@/lib/utils';

const MAJORS = [
  'All Majors',
  'Computer Science & Engineering',
  'Electrical & Electronic Engineering',
  'Software Engineering',
  'Business Administration',
  'Architecture & Design',
  'Data Science & AI',
  'Civil Engineering',
];

const UNIVERSITIES = [
  'All Campuses',
  'SMUCT',
  'BUET',
  'DU',
  'NSU',
  'BRAC University',
  'IUT',
  'AUST',
  'AIUB',
  'UIU',
];

const POPULAR_SKILLS = [
  'React',
  'Next.js',
  'Node.js',
  'TypeScript',
  'Python',
  'Figma',
  'AI/ML',
  'Tailwind CSS',
  'PostgreSQL',
];

interface PeopleFilterPanelProps {
  searchInput: string;
  setSearchInput: (v: string) => void;
  selectedMajor: string;
  setSelectedMajor: (v: string) => void;
  selectedUniversity: string;
  setSelectedUniversity: (v: string) => void;
  selectedSkill: string | null;
  setSelectedSkill: (v: string | null) => void;
  availableOnly: boolean;
  setAvailableOnly: (v: boolean) => void;
  hasActiveFilters: boolean;
  onResetFilters: () => void;
  onPageReset: () => void;
}

export function PeopleFilterPanel({
  searchInput,
  setSearchInput,
  selectedMajor,
  setSelectedMajor,
  selectedUniversity,
  setSelectedUniversity,
  selectedSkill,
  setSelectedSkill,
  availableOnly,
  setAvailableOnly,
  hasActiveFilters,
  onResetFilters,
  onPageReset,
}: PeopleFilterPanelProps) {
  return (
    <>
      <div className="relative">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground/70" />
        <input
          type="text"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          placeholder="Search by student name, university, major, or skill (e.g. React, Next.js, Python)..."
          className="w-full pl-12 pr-12 py-3.5 rounded-2xl bg-card/90 border border-border/80 focus:border-primary focus:ring-4 focus:ring-primary/15 text-sm text-foreground placeholder:text-muted-foreground/60 shadow-xs transition-all outline-hidden"
        />
        {searchInput && (
          <button
            onClick={() => setSearchInput('')}
            className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer"
            title="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="bg-card/70 border border-foreground/10 dark:border-foreground/5 rounded-3xl p-4 sm:p-5 shadow-xs backdrop-blur-md space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
          <div className="flex items-center gap-2 text-xs font-bold text-foreground">
            <Filter className="w-4 h-4 text-primary" />
            <span>Faceted Filters</span>
            {hasActiveFilters && (
              <span className="ml-1 text-[10px] font-semibold text-primary bg-primary/10 px-2 py-0.5 rounded-full">
                Active
              </span>
            )}
          </div>

          {hasActiveFilters && (
            <button
              onClick={onResetFilters}
              className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary transition-colors cursor-pointer font-medium"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <button
            type="button"
            onClick={() => setAvailableOnly(!availableOnly)}
            className={cn(
              'flex items-center justify-between px-3.5 py-2.5 rounded-2xl border text-xs font-semibold transition-all cursor-pointer select-none',
              availableOnly
                ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                : 'bg-muted/40 border-border/60 text-muted-foreground hover:bg-muted/70 hover:text-foreground'
            )}
          >
            <span className="flex items-center gap-2">
              <span
                className={cn(
                  'w-2 h-2 rounded-full',
                  availableOnly ? 'bg-emerald-500 shadow-xs shadow-emerald-500/80' : 'bg-zinc-400'
                )}
              />
              Available for Squads
            </span>
            <span className="text-[10px] uppercase font-bold tracking-wider opacity-80">
              {availableOnly ? 'Active' : 'Off'}
            </span>
          </button>

          <div className="relative">
            <select
              value={selectedMajor}
              onChange={(e) => {
                setSelectedMajor(e.target.value);
                onPageReset();
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-muted/40 border border-border/60 text-xs font-medium text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all outline-hidden cursor-pointer appearance-none"
            >
              {MAJORS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <GraduationCap className="w-3.5 h-3.5 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={selectedUniversity}
              onChange={(e) => {
                setSelectedUniversity(e.target.value);
                onPageReset();
              }}
              className="w-full px-3.5 py-2.5 rounded-2xl bg-muted/40 border border-border/60 text-xs font-medium text-foreground focus:border-primary focus:ring-2 focus:ring-primary/15 transition-all outline-hidden cursor-pointer appearance-none"
            >
              {UNIVERSITIES.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
            </select>
            <Building2 className="w-3.5 h-3.5 text-muted-foreground absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <p className="text-[11px] font-semibold text-muted-foreground">Filter by Skillsets:</p>
          <div className="flex flex-wrap gap-1.5">
            {POPULAR_SKILLS.map((skill) => {
              const isSelected = selectedSkill?.toLowerCase() === skill.toLowerCase();
              return (
                <button
                  key={skill}
                  type="button"
                  onClick={() => {
                    setSelectedSkill(isSelected ? null : skill);
                    onPageReset();
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-xl text-xs font-medium border transition-all cursor-pointer select-none',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs shadow-primary/30 font-semibold'
                      : 'bg-muted/30 border-border/50 text-foreground/80 hover:bg-muted hover:border-border'
                  )}
                >
                  {skill}
                </button>
              );
            })}
            {selectedSkill && !POPULAR_SKILLS.some((s) => s.toLowerCase() === selectedSkill.toLowerCase()) && (
              <span className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-primary text-primary-foreground border border-primary">
                {selectedSkill}
              </span>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
