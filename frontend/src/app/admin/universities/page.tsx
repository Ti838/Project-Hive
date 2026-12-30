'use client';

import { useEffect, useState } from 'react';
import { GraduationCap, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export default function AdminUniversitiesPage() {
  const [items, setItems] = useState<any[]>([]);
  const [imports, setImports] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const [u, imp] = await Promise.all([api.universities.adminList({ limit: 50 }), api.universities.adminImports()]);
    if (u.ok) setItems(u.universities || []);
    else setError(u.error || 'Could not load universities.');
    if (imp.ok) setImports(imp.imports || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const setStatus = async (id: string, action: string) => {
    const res = await api.universities.adminSetStatus(id, { action });
    if (res.ok) load();
  };

  const rollback = async (importId: string) => {
    const res = await api.universities.adminRollbackImport(importId);
    if (res.ok) load();
  };

  if (loading) return <div className="p-8 flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><GraduationCap className="w-6 h-6 text-primary" /> Universities &amp; Imports</h1>
      {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
      <div className="rounded-2xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="border-b border-border text-xs uppercase text-muted-foreground">
            <tr><th className="p-3 text-left">Name</th><th className="p-3 text-left">Country</th><th className="p-3 text-left">Status</th><th className="p-3 text-right">Actions</th></tr>
          </thead>
          <tbody>
            {items.map((u) => (
              <tr key={u.id} className="border-b border-border last:border-0">
                <td className="p-3 font-medium text-foreground">{u.name}</td>
                <td className="p-3 text-muted-foreground">{u.country}</td>
                <td className="p-3"><Badge size="sm">{u.status}</Badge> {u.verification_status === 'verified' && <Badge size="sm" variant="emerald"><CheckCircle2 className="w-3 h-3" /> Verified</Badge>}</td>
                <td className="p-3 text-right space-x-2">
                  {u.status === 'pending' && <Button size="sm" onClick={() => setStatus(u.id, 'approve')}>Approve</Button>}
                  {u.status === 'pending' && <Button size="sm" variant="outline" onClick={() => setStatus(u.id, 'reject')}>Reject</Button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Import History</h2>
        {imports.length === 0 ? <p className="text-sm text-muted-foreground">No imports recorded yet.</p> : imports.map((imp) => (
          <div key={imp.id} className="rounded-xl border border-border bg-card p-4 flex flex-wrap items-center justify-between gap-2 text-sm">
            <div><span className="font-semibold text-foreground">{imp.source?.name || imp.format}</span> — {imp.inserted_rows} inserted, {imp.duplicate_rows} duplicates, {imp.failed_rows} failed</div>
            <Button size="sm" variant="outline" leftIcon={<RotateCcw className="w-3.5 h-3.5" />} onClick={() => rollback(imp.id)}>Rollback</Button>
          </div>
        ))}
      </section>
    </div>
  );
}
