'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Mail, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';

export default function InvitationsPage() {
  const [invitations, setInvitations] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    const res = await api.platform.myInvitations();
    if (res.ok) {
      setInvitations(res.invitations || []);
      setApplications(res.applications || []);
    } else setError(res.error || 'Could not load invitations.');
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const respond = async (id: string, decision: 'accept' | 'reject') => {
    setBusyId(id);
    const res = await api.platform.respondInvitation(id, decision);
    setBusyId(null);
    if (res.ok) load();
    else setError(res.error || 'Action failed.');
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-8">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Mail className="w-6 h-6 text-primary" /> Invitations &amp; Applications</h1>
      {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">Project Invitations</h2>
        {invitations.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No invitations yet.</div>
        ) : invitations.map((inv) => (
          <div key={inv.id} className="rounded-2xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Link href={`/projects/${inv.project?.id}`} className="font-semibold text-foreground hover:text-primary">{inv.project?.title || 'Project'}</Link>
              <p className="text-xs text-muted-foreground mt-0.5">Role: {inv.role} • Status: {inv.status}</p>
              {inv.message && <p className="text-xs text-muted-foreground mt-1">{inv.message}</p>}
            </div>
            {inv.status === 'pending' ? (
              <div className="flex gap-2">
                <Button size="sm" isLoading={busyId === inv.id} onClick={() => respond(inv.id, 'accept')}>Accept</Button>
                <Button size="sm" variant="outline" isLoading={busyId === inv.id} onClick={() => respond(inv.id, 'reject')}>Decline</Button>
              </div>
            ) : <Badge>{inv.status}</Badge>}
          </div>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-foreground">My Applications</h2>
        {applications.length === 0 ? (
          <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">You have not applied to any projects yet.</div>
        ) : applications.map((app) => (
          <div key={app.id} className="rounded-2xl border border-border bg-card p-4 flex items-center justify-between gap-3">
            <div>
              <Link href={`/projects/${app.project?.id}`} className="font-semibold text-foreground hover:text-primary">{app.project?.title || 'Project'}</Link>
              <p className="text-xs text-muted-foreground mt-0.5">Role: {app.role || 'Member'}</p>
            </div>
            <Badge variant={app.status === 'accepted' ? 'emerald' : app.status === 'rejected' ? 'rose' : 'amber'}>{app.status}</Badge>
          </div>
        ))}
      </section>
    </div>
  );
}
