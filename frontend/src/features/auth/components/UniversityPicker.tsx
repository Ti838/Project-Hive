'use client';

// Searchable university autocomplete backed by /api/universities with Bangladesh UGC fallback and custom entry.

import { useState, useMemo, useRef, useEffect } from 'react';
import { School, ChevronDown, Check, Plus, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { BANGLADESH_UNIVERSITIES } from '@/lib/universities';

interface UniversityPickerProps {
  value: string;
  error?: string;
  onSelect: (university: string) => void;
}

export function UniversityPicker({ value, error, onSelect }: UniversityPickerProps) {
  const [uniSearch, setUniSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [apiResults, setApiResults] = useState<string[]>([]);
  const [loadingApi, setLoadingApi] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const timer = setTimeout(async () => {
      setLoadingApi(true);
      const res = await api.universities.list({
        search: uniSearch.trim() || undefined,
        limit: 25,
      });
      if (!active) return;
      setLoadingApi(false);
      if (res.ok && Array.isArray(res.universities)) {
        setApiResults(res.universities.map((u: any) => String(u.name)).filter(Boolean));
      } else {
        setApiResults([]);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, uniSearch]);

  const filteredUniversities = useMemo(() => {
    const q = uniSearch.trim().toLowerCase();
    const localMatches = q
      ? BANGLADESH_UNIVERSITIES.filter((u) => u.toLowerCase().includes(q))
      : BANGLADESH_UNIVERSITIES;
    const merged: string[] = [];
    const seen = new Set<string>();
    for (const item of [...apiResults, ...localMatches]) {
      const key = item.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
      if (merged.length >= 25) break;
    }
    return merged;
  }, [apiResults, uniSearch]);

  const trimmedQuery = uniSearch.trim();
  const hasExactMatch = trimmedQuery
    ? filteredUniversities.some((u) => u.trim().toLowerCase() === trimmedQuery.toLowerCase())
    : true;

  const choose = (uni: string) => {
    onSelect(uni);
    setIsOpen(false);
    setUniSearch('');
  };

  return (
    <div ref={dropdownRef} className="relative">
      <label className="block text-[11px] font-semibold text-foreground mb-1">University / Institution</label>
      <div
        role="button"
        tabIndex={0}
        onClick={() => setIsOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setIsOpen((o) => !o);
          }
        }}
        className={`w-full h-8.5 px-3 bg-muted/40 border ${
          error ? 'border-destructive' : 'border-input hover:border-border'
        } rounded-xl flex items-center justify-between text-xs text-foreground cursor-pointer transition-all`}
      >
        <div className="flex items-center gap-2 truncate">
          <School className="w-4 h-4 text-muted-foreground shrink-0" />
          <span className={value ? 'text-foreground truncate' : 'text-muted-foreground'}>
            {value || 'Search or select your university...'}
          </span>
        </div>
        <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-1.5 p-2 bg-card border border-border rounded-2xl shadow-2xl z-50 animate-in fade-in zoom-in-95 duration-150">
          <div className="relative mb-2">
            <input
              type="text"
              placeholder="Type university name (e.g. BUET, DU, MIT)..."
              value={uniSearch}
              onChange={(e) => setUniSearch(e.target.value)}
              className="w-full h-9 px-3 pr-8 bg-muted/40 border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              autoFocus
            />
            {loadingApi && <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground absolute right-2.5 top-2.5" />}
          </div>
          <div className="max-h-56 overflow-y-auto space-y-1">
            {filteredUniversities.map((uni) => (
              <div
                key={uni}
                onClick={() => choose(uni)}
                className="px-3 py-2 rounded-lg text-xs text-foreground hover:bg-primary/10 cursor-pointer flex items-center justify-between"
              >
                <span className="truncate">{uni}</span>
                {value === uni && <Check className="w-3.5 h-3.5 text-primary shrink-0" />}
              </div>
            ))}
            {trimmedQuery.length >= 2 && !hasExactMatch && (
              <div
                onClick={() => choose(trimmedQuery)}
                className="px-3 py-2 rounded-lg text-xs text-primary hover:bg-primary/10 cursor-pointer flex items-center gap-2 border-t border-border/60 mt-1 pt-2"
              >
                <Plus className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">Use &ldquo;{trimmedQuery}&rdquo;</span>
              </div>
            )}
            {filteredUniversities.length === 0 && trimmedQuery.length < 2 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">Type at least 2 characters to search or add your university.</p>
            )}
          </div>
        </div>
      )}
      {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
