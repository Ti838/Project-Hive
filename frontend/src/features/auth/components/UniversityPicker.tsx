'use client';

// Searchable university autocomplete input with custom campus entry.

import { useState, useMemo, useRef, useEffect } from 'react';
import { School, ChevronDown, Check } from 'lucide-react';
import { BANGLADESH_UNIVERSITIES } from '@/lib/universities';

interface UniversityPickerProps {
  value: string;
  error?: string;
  onSelect: (university: string) => void;
}

export function UniversityPicker({ value, error, onSelect }: UniversityPickerProps) {
  const [uniSearch, setUniSearch] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredUniversities = useMemo(() => {
    if (!uniSearch) return BANGLADESH_UNIVERSITIES.slice(0, 8);
    const q = uniSearch.toLowerCase();
    return BANGLADESH_UNIVERSITIES.filter((u) => u.toLowerCase().includes(q)).slice(0, 8);
  }, [uniSearch]);

  return (
    <div ref={dropdownRef} className="relative">
      <label className="block text-xs font-semibold text-foreground mb-1">University / Institution</label>
      <div
        onClick={() => setIsOpen(!isOpen)}
        className={`w-full h-10 px-3 bg-muted/40 border ${
          error ? 'border-destructive' : 'border-input hover:border-border'
        } rounded-xl flex items-center justify-between text-xs sm:text-sm text-foreground cursor-pointer transition-all`}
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
          <input
            type="text"
            placeholder="Type university name (e.g. BUET, DU, BRAC)..."
            value={uniSearch}
            onChange={(e) => setUniSearch(e.target.value)}
            className="w-full h-9 px-3 mb-2 bg-muted/40 border border-input rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            autoFocus
          />
          <div className="max-h-48 overflow-y-auto space-y-1">
            {filteredUniversities.map((uni) => (
              <div
                key={uni}
                onClick={() => {
                  onSelect(uni);
                  setIsOpen(false);
                  setUniSearch('');
                }}
                className="px-3 py-2 rounded-lg text-xs text-foreground hover:bg-primary/10 cursor-pointer flex items-center justify-between"
              >
                <span className="truncate">{uni}</span>
                {value === uni && <Check className="w-3.5 h-3.5 text-primary" />}
              </div>
            ))}
          </div>
        </div>
      )}
      {error && <p className="mt-1 text-[11px] text-destructive">{error}</p>}
    </div>
  );
}
