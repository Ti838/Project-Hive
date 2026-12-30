'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ExternalLink, GraduationCap, Loader2, Users, FolderKanban } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge } from '@/components/ui/Badge';

export default function UniversityDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api.universities.getById(id).then((res) => {
      if (res.ok) setData(res);
      else setError(res.error || 'University not found.');
      setLoading(false);
    });
  }, [id]);

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error || !data?.university) return <div className="max-w-3xl mx-auto p-6 text-sm text-destructive">{error || 'University not found.'}</div>;

  const { university: u, departments = [], students = [], studentCount = 0, projects = [], projectCount = 0 } = data;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <Link href="/universities" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> Back to directory
      </Link>

      <div className="rounded-2xl border border-border bg-card p-6 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <GraduationCap className="w-7 h-7 text-primary" />
          <h1 className="text-2xl font-bold text-foreground">{u.name}</h1>
          {u.verification_status === 'verified' && <Badge variant="emerald"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</Badge>}
        </div>
        <p className="text-sm text-muted-foreground">{[u.city, u.region, u.country].filter(Boolean).join(', ')}</p>
        {u.description && <p className="text-sm text-foreground leading-relaxed">{u.description}</p>}
        {u.website && (
          <a href={u.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline">
            Official website <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <div className="flex flex-wrap gap-4 pt-2 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><Users className="w-4 h-4" /> {studentCount} students</span>
          <span className="inline-flex items-center gap-1.5"><FolderKanban className="w-4 h-4" /> {projectCount} public projects</span>
        </div>
      </div>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Departments</h2>
        {departments.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No departments listed yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {departments.map((d: any) => (
              <div key={d.id} className="rounded-xl border border-border bg-card p-4">
                <p className="font-semibold text-foreground">{d.name}</p>
                {d.faculty && <p className="text-xs text-muted-foreground">{d.faculty}</p>}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Public Projects</h2>
        {projects.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No public projects yet.</div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {projects.map((p: any) => (
              <Link key={p.id} href={`/projects/${p.id}`} className="rounded-xl border border-border bg-card p-4 hover:border-primary/40 transition-colors">
                <p className="font-semibold text-foreground">{p.title}</p>
                <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{p.summary}</p>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Students</h2>
        {students.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No public student profiles yet.</div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {students.map((s: any) => (
              <Link key={s.id} href={`/portfolio/${s.id}`} className="rounded-xl border border-border bg-card p-3 hover:border-primary/40 transition-colors">
                <p className="text-sm font-semibold text-foreground truncate">{s.first_name} {s.last_name}</p>
                <p className="text-xs text-muted-foreground truncate">{s.major || 'Student'}</p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
