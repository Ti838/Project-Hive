'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Bookmark, Heart, LayoutDashboard, Loader2, Send } from 'lucide-react';
import { request } from '@/lib/api-client/client';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export default function ProjectDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [applyMsg, setApplyMsg] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await request<any>(`/projects/${id}`);
    if (res.ok) setData(res);
    else setError(res.error || 'Project not found.');
    setLoading(false);
  };

  useEffect(() => { if (id) load(); }, [id]);

  const act = async (path: string, body?: any) => {
    const res = await request<any>(`/projects/${id}${path}`, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
    setFeedback(res.ok ? (res.message || 'Done.') : (res.error || 'Action failed.'));
    if (res.ok) load();
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error || !data?.project) return <div className="max-w-3xl mx-auto p-6 text-sm text-destructive">{error || 'Project not found.'}</div>;

  const p = data.project;
  const isMember = Boolean(data.membership);

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> Back to projects
      </Link>
      <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground">{p.title}</h1>
              <Badge variant="amber" size="sm">{p.status}</Badge>
              {p.category && <Badge size="sm">{p.category}</Badge>}
            </div>
            {p.summary && <p className="text-sm text-muted-foreground mt-1">{p.summary}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" leftIcon={<Heart className="w-4 h-4" />} onClick={() => act('/like')}>Like ({p.likes ?? 0})</Button>
            <Button size="sm" variant="outline" leftIcon={<Bookmark className="w-4 h-4" />} onClick={() => act('/save')}>Save</Button>
            {isMember && <Link href={`/projects/${id}/workspace`}><Button size="sm" leftIcon={<LayoutDashboard className="w-4 h-4" />}>Open Workspace</Button></Link>}
          </div>
        </div>
        <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{p.description}</p>
        {Array.isArray(p.required_skills) && p.required_skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">{p.required_skills.map((s: string) => <Badge key={s} size="sm">{s}</Badge>)}</div>
        )}
        {feedback && <p className="text-sm text-primary">{feedback}</p>}
      </div>

      {!isMember && p.looking_for_members && (
        <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
          <h2 className="font-bold text-foreground">Apply to Join</h2>
          <textarea rows={2} value={applyMsg} onChange={(e) => setApplyMsg(e.target.value)} placeholder="Briefly share your skills and why you want to join..." className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary" />
          <Button size="sm" leftIcon={<Send className="w-4 h-4" />} onClick={() => act('/applications', { role: 'Contributor', message: applyMsg })}>Send Application</Button>
        </div>
      )}
    </div>
  );
}
