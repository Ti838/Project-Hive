'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { GraduationCap, Search, Plus, CheckCircle2, Globe, Loader2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

export default function UniversitiesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [countries, setCountries] = useState<Array<{ country_code: string; country: string; total: number }>>([]);
  const [search, setSearch] = useState('');
  const [country, setCountry] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showSubmit, setShowSubmit] = useState(false);
  const [subName, setSubName] = useState('');
  const [subCountry, setSubCountry] = useState('');
  const [subCity, setSubCity] = useState('');
  const [subWebsite, setSubWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await api.universities.list({ search: search.trim() || undefined, country: country || undefined, limit: 48 });
    if (res.ok) setItems(res.universities || []);
    else setError(res.error || 'Could not load universities.');
    setLoading(false);
  }, [search, country]);

  useEffect(() => {
    api.universities.countries().then((r) => {
      if (r.ok) setCountries(r.countries || []);
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    const res = await api.universities.submit({
      name: subName.trim(),
      country: subCountry.trim(),
      city: subCity.trim() || undefined,
      website: subWebsite.trim() || undefined,
    });
    setSubmitting(false);
    if (res.ok) {
      setFeedback(res.message || 'Submitted for review.');
      setSubName(''); setSubCountry(''); setSubCity(''); setSubWebsite('');
      setShowSubmit(false);
    } else {
      setFeedback(res.error || 'Could not submit university.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-foreground">
            <GraduationCap className="w-6 h-6 text-primary" /> University Directory
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Browse institutions, departments, students, and public projects.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/university"><Button variant="outline" size="sm">My University</Button></Link>
          <Button size="sm" leftIcon={<Plus className="w-4 h-4" />} onClick={() => setShowSubmit(true)}>Suggest University</Button>
        </div>
      </div>

      {feedback && (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-foreground">{feedback}</div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <Input
            placeholder="Search by name, short name, or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="w-4 h-4" />}
          />
        </div>
        <select
          aria-label="Filter by country"
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:border-primary"
        >
          <option value="">All countries</option>
          {countries.map((c) => (
            <option key={c.country_code} value={c.country_code}>{c.country} ({c.total})</option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16 text-muted-foreground gap-2 text-sm">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading universities...
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">{error}</div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center space-y-2">
          <Globe className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="font-semibold text-foreground">No universities found</p>
          <p className="text-sm text-muted-foreground">Try another search or suggest a missing institution.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((u) => (
            <Link
              key={u.id}
              href={`/universities/${u.id}`}
              className="rounded-2xl border border-border bg-card p-5 hover:border-primary/40 transition-colors space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="font-semibold text-foreground leading-snug">{u.name}</h2>
                {u.verification_status === 'verified' && (
                  <Badge variant="emerald" size="sm"><CheckCircle2 className="w-3 h-3" /> Verified</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{[u.city, u.country].filter(Boolean).join(', ')}</p>
              {u.ownership && <Badge size="sm">{u.ownership}</Badge>}
            </Link>
          ))}
        </div>
      )}

      {showSubmit && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-sm" role="dialog" aria-modal="true">
          <form onSubmit={handleSubmit} className="w-full max-w-md rounded-2xl border border-border bg-card p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-foreground">Suggest a University</h2>
              <button type="button" onClick={() => setShowSubmit(false)} aria-label="Close" className="p-1 text-muted-foreground hover:text-foreground"><X className="w-4 h-4" /></button>
            </div>
            <Input label="Institution Name" required value={subName} onChange={(e) => setSubName(e.target.value)} />
            <Input label="Country" required value={subCountry} onChange={(e) => setSubCountry(e.target.value)} placeholder="e.g. Bangladesh" />
            <Input label="City" value={subCity} onChange={(e) => setSubCity(e.target.value)} />
            <Input label="Website" type="url" value={subWebsite} onChange={(e) => setSubWebsite(e.target.value)} placeholder="https://" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowSubmit(false)}>Cancel</Button>
              <Button type="submit" size="sm" isLoading={submitting}>Submit</Button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
