'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, User as UserIcon, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';

export default function PortfolioPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api.platform.portfolio(id).then((res) => {
      if (res.ok) setData(res);
      else setError(res.error || 'Portfolio not found.');
      setLoading(false);
    });
  }, [id]);

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error || !(data?.profile || data?.user)) return <div className="max-w-3xl mx-auto p-6 text-sm text-destructive">{error || 'Portfolio not available.'}</div>;

  const user = data.profile || data.user;
  const projects = data.projects || [];

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-primary/15 text-primary flex items-center justify-center"><UserIcon className="w-6 h-6" /></div>
          <div>
            <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
              {user.first_name} {user.last_name}
              {(user.universityVerified || user.university_verified_at) && <Badge variant="emerald" size="sm"><CheckCircle2 className="w-3 h-3" /> Verified</Badge>}
            </h1>
            <p className="text-sm text-muted-foreground">{[user.major, user.university].filter(Boolean).join(' • ')}</p>
          </div>
        </div>
        {user.bio && <p className="text-sm text-foreground leading-relaxed">{user.bio}</p>}
        {Array.isArray(user.skills) && user.skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">{user.skills.map((s: string) => <Badge key={s} size="sm">{s}</Badge>)}</div>
        )}
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Public Projects ({projects.length})</h2>
        {projects.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No public projects yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((p: any) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="rounded-xl border border-border bg-card p-4 hover:border-primary/40 transition-colors">
                <p className="font-semibold text-foreground">{p.title}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.summary || p.description}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
