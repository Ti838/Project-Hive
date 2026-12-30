'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { FolderKanban, Plus, RotateCcw, Trash2, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { request } from '@/lib/api-client/client';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export default function MyProjectsPage() {
  const [tab, setTab] = useState<'active' | 'trash'>('active');
  const [projects, setProjects] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true); setError(null);
    const res = await request<{ projects: any[] }>(`/projects/mine${tab === 'trash' ? '?deleted=true' : ''}`);
    if (res.ok) setProjects(res.projects || []);
    else setError(res.error || 'Could not load projects.');
    setLoading(false);
  };

  useEffect(() => { load(); }, [tab]);

  const restore = async (id: string) => {
    const res = await request(`/projects/${id}/restore`, { method: 'POST' });
    if (res.ok) load();
  };

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><FolderKanban className="w-6 h-6 text-primary" /> My Projects</h1>
        <Link href="/projects/new"><Button size="sm" leftIcon={<Plus className="w-4 h-4" />}>New Project</Button></Link>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant={tab === 'active' ? 'primary' : 'outline'} onClick={() => setTab('active')}>Active</Button>
        <Button size="sm" variant={tab === 'trash' ? 'primary' : 'outline'} leftIcon={<Trash2 className="w-3.5 h-3.5" />} onClick={() => setTab('trash')}>Trash</Button>
      </div>
      {loading ? (
        <div className="py-12 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>
      ) : projects.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center text-sm text-muted-foreground">
          {tab === 'trash' ? 'Trash is empty.' : 'You have no projects yet.'}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => (
            <div key={p.id} className="rounded-2xl border border-border bg-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <Link href={`/projects/${p.id}`} className="font-bold text-foreground hover:text-primary">{p.title}</Link>
                <Badge size="sm">{p.status}</Badge>
              </div>
              <p className="text-xs text-muted-foreground line-clamp-2">{p.summary || p.description}</p>
              <div className="flex gap-2 pt-1">
                {tab === 'trash' ? (
                  <Button size="sm" variant="outline" leftIcon={<RotateCcw className="w-3.5 h-3.5" />} onClick={() => restore(p.id)}>Restore</Button>
                ) : (
                  <>
                    <Link href={`/projects/${p.id}`}><Button size="sm" variant="outline">Details</Button></Link>
                    <Link href={`/projects/${p.id}/workspace`}><Button size="sm">Workspace</Button></Link>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
