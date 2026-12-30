'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Search, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Input } from '@/components/ui/Input';

function SearchInner() {
  const params = useSearchParams();
  const [q, setQ] = useState(params.get('q') || '');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setData(null); return; }
    const t = setTimeout(async () => {
      setLoading(true);
      const res = await api.platform.search(term);
      if (res.ok) setData(res);
      setLoading(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const sections: Array<[string, any[], (item: any) => string, (item: any) => string]> = [
    ['Projects', data?.projects || [], (i) => `/projects/${i.id}`, (i) => i.title],
    ['Teams', data?.teams || [], (i) => `/teams/${i.id}`, (i) => i.name],
    ['People', data?.people || data?.users || [], (i) => `/portfolio/${i.id}`, (i) => `${i.first_name || ''} ${i.last_name || ''}`.trim()],
    ['Universities', data?.universities || [], (i) => `/universities/${i.id}`, (i) => i.name],
  ];

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Search className="w-6 h-6 text-primary" /> Global Search</h1>
      <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search projects, teams, people, and universities..." leftIcon={<Search className="w-4 h-4" />} />
      {loading && <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Searching...</div>}
      {data && sections.map(([label, items, hrefFn, titleFn]) => (
        <section key={label} className="space-y-2">
          <h2 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{label} ({items.length})</h2>
          {items.length === 0 ? (
            <p className="text-xs text-muted-foreground">No matching {label.toLowerCase()}.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {items.map((item: any) => (
                <Link key={item.id} href={hrefFn(item)} className="rounded-xl border border-border bg-card p-3.5 hover:border-primary/40 transition-colors text-sm font-medium text-foreground">
                  {titleFn(item)}
                </Link>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}

export default function SearchPage() {
  return <Suspense fallback={<div className="p-10 text-center text-muted-foreground">Loading...</div>}><SearchInner /></Suspense>;
}
