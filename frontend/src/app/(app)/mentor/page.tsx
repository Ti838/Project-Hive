'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Award, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';

export default function MentorDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.platform.myWork().then((res) => {
      if (res.ok) setData(res);
      else setError(res.error || 'Could not load mentor dashboard.');
      setLoading(false);
    });
  }, []);

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error) return <div className="max-w-3xl mx-auto p-6 text-sm text-destructive">{error}</div>;

  const projects = data?.projects || [];
  const tasks = data?.tasks || [];

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Award className="w-6 h-6 text-primary" /> Mentor &amp; Work Dashboard</h1>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="font-bold text-foreground">Assigned Projects ({projects.length})</h2>
          {projects.length === 0 ? <p className="text-sm text-muted-foreground">No projects assigned yet.</p> : (
            <div className="space-y-2">
              {projects.map((p: any) => (
                <Link key={p.id || p.project_id} href={`/projects/${p.project_id || p.id}/workspace`} className="block rounded-xl border border-border p-3 hover:border-primary/40 text-sm font-medium text-foreground">
                  {p.project?.title || p.title || 'Project'}
                </Link>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="font-bold text-foreground">Open Tasks ({tasks.length})</h2>
          {tasks.length === 0 ? <p className="text-sm text-muted-foreground">No open tasks right now.</p> : (
            <div className="space-y-2">
              {tasks.map((t: any) => (
                <div key={t.id} className="rounded-xl border border-border p-3 text-sm text-foreground">{t.title}</div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
