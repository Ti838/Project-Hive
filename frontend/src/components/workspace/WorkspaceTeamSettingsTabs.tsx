'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Users, UserPlus, Check, X, Trash2, Settings, ArrowRight, RotateCcw } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

interface Props {
  projectId: string;
  overview: any;
  onReload: () => void;
  onError: (msg: string | null) => void;
}

export function WorkspaceTeamTab({ projectId, overview, onReload, onError }: Props) {
  const canLead = overview?.role === 'leader' || overview?.role === 'co_leader';
  const [applications, setApplications] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [inviteQuery, setInviteQuery] = useState('');
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [inviteRole, setInviteRole] = useState<'member' | 'co_leader' | 'mentor'>('member');
  const [notice, setNotice] = useState<string | null>(null);

  const loadLeadData = useCallback(async () => {
    if (!canLead) return;
    const [apps, invs] = await Promise.all([
      api.workspace.listApplications(projectId),
      api.workspace.listInvitations(projectId),
    ]);
    if (apps.ok) setApplications(apps.applications || []);
    if (invs.ok) setInvitations(invs.invitations || []);
  }, [projectId, canLead]);

  useEffect(() => { loadLeadData(); }, [loadLeadData]);

  const handleReview = async (applicationId: string, decision: 'accept' | 'reject') => {
    onError(null); setNotice(null);
    const res = await api.workspace.reviewApplication(projectId, applicationId, decision);
    if (res.ok) {
      setNotice(decision === 'accept' ? 'Application accepted.' : 'Application rejected.');
      loadLeadData(); onReload();
    } else onError(res.error || 'Could not process application.');
  };

  const handleSearchUsers = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteQuery.trim()) return;
    const res = await api.platform.search(inviteQuery.trim(), 'users');
    if (res.ok) setSearchResults(res.results?.users || res.users || []);
  };

  const handleInvite = async (userId: string) => {
    onError(null); setNotice(null);
    const res = await api.workspace.inviteMember(projectId, { userId, role: inviteRole });
    if (res.ok) {
      setNotice('Invitation sent.');
      setSearchResults([]);
      setInviteQuery('');
      loadLeadData();
    } else onError(res.error || 'Could not send invitation.');
  };

  const handleCancelInvite = async (invitationId: string) => {
    const res = await api.workspace.cancelInvitation(projectId, invitationId);
    if (res.ok) loadLeadData();
    else onError(res.error || 'Could not cancel invitation.');
  };

  const handleRemoveMember = async (userId: string) => {
    const res = await api.workspace.removeMember(projectId, userId);
    if (res.ok) onReload();
    else onError(res.error || 'Could not remove member.');
  };

  const members: any[] = overview?.members || [];
  const pendingApps = applications.filter((a) => a.status === 'pending');

  return (
    <div className="space-y-6 max-w-4xl">
      {notice && <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">{notice}</div>}

      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <h2 className="font-bold flex items-center gap-2 text-foreground"><Users className="w-4 h-4 text-primary" /> Team Roster ({members.length})</h2>
        <div className="divide-y divide-border/60">
          {members.map((m) => {
            const name = m.user ? `${m.user.first_name || ''} ${m.user.last_name || ''}`.trim() || 'Member' : 'Member';
            return (
              <div key={m.user_id} className="py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <Link href={`/portfolio/${m.user_id}`} className="font-medium text-sm text-foreground hover:text-primary">{name}</Link>
                  {m.user?.university && <p className="text-xs text-muted-foreground">{m.user.university}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge size="sm">{m.role}</Badge>
                  {canLead && m.role !== 'leader' && (
                    <Button size="sm" variant="ghost" onClick={() => handleRemoveMember(m.user_id)} aria-label="Remove member" className="text-destructive hover:text-destructive">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {canLead && (
        <>
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h2 className="font-bold flex items-center gap-2 text-foreground"><UserPlus className="w-4 h-4 text-primary" /> Invite Member</h2>
            <form onSubmit={handleSearchUsers} className="flex flex-wrap gap-2">
              <Input value={inviteQuery} onChange={(e) => setInviteQuery(e.target.value)} placeholder="Search student by name or skill..." className="flex-1 min-w-[180px]" />
              <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value as any)} className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground">
                <option value="member">Member</option>
                <option value="co_leader">Co-Leader</option>
                <option value="mentor">Mentor</option>
              </select>
              <Button type="submit" size="sm">Search</Button>
            </form>
            {searchResults.length > 0 && (
              <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden">
                {searchResults.map((u) => (
                  <div key={u.id} className="p-3 flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-foreground">{`${u.first_name || ''} ${u.last_name || ''}`.trim() || u.email || u.id}</span>
                    <Button size="sm" onClick={() => handleInvite(u.id)}>Invite</Button>
                  </div>
                ))}
              </div>
            )}
            {invitations.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <p className="text-xs font-semibold text-muted-foreground">Pending Invitations ({invitations.length})</p>
                {invitations.map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between text-xs border border-border/60 rounded-lg px-3 py-2">
                    <span className="text-foreground">{inv.invitee?.first_name || inv.invitee_id} • {inv.role} ({inv.status})</span>
                    {inv.status === 'pending' && (
                      <Button size="sm" variant="ghost" onClick={() => handleCancelInvite(inv.id)} aria-label="Cancel invitation"><X className="w-3.5 h-3.5" /></Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h2 className="font-bold text-foreground">Pending Applications ({pendingApps.length})</h2>
            {pendingApps.length === 0 ? (
              <p className="text-xs text-muted-foreground">No pending applications.</p>
            ) : pendingApps.map((app) => (
              <div key={app.id} className="rounded-xl border border-border p-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-sm font-medium text-foreground">{app.applicant ? `${app.applicant.first_name || ''} ${app.applicant.last_name || ''}`.trim() : app.user_id}</p>
                  {app.message && <p className="text-xs text-muted-foreground mt-0.5">{app.message}</p>}
                </div>
                <div className="flex items-center gap-1.5">
                  <Button size="sm" leftIcon={<Check className="w-3.5 h-3.5" />} onClick={() => handleReview(app.id, 'accept')}>Accept</Button>
                  <Button size="sm" variant="outline" leftIcon={<X className="w-3.5 h-3.5" />} onClick={() => handleReview(app.id, 'reject')}>Reject</Button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function WorkspaceSettingsTab({ projectId, overview, onReload, onError }: Props) {
  const router = useRouter();
  const isLeader = overview?.role === 'leader';
  const nextStatuses: string[] = overview?.nextStatuses || [];
  const [busy, setBusy] = useState(false);

  const changeStatus = async (status: string) => {
    setBusy(true); onError(null);
    const res = await api.workspace.changeStatus(projectId, status);
    setBusy(false);
    if (res.ok) onReload();
    else onError(res.error || 'Could not change project status.');
  };

  const softDelete = async () => {
    if (!confirm('Move this project to Trash? You can restore it from My Projects.')) return;
    setBusy(true); onError(null);
    const res = await api.workspace.deleteProject(projectId);
    setBusy(false);
    if (res.ok) router.push('/projects/mine');
    else onError(res.error || 'Could not delete project.');
  };

  const restore = async () => {
    setBusy(true); onError(null);
    const res = await api.workspace.restoreProject(projectId);
    setBusy(false);
    if (res.ok) onReload();
    else onError(res.error || 'Could not restore project.');
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <h2 className="font-bold flex items-center gap-2 text-foreground"><Settings className="w-4 h-4 text-primary" /> Project Lifecycle</h2>
        <p className="text-xs text-muted-foreground">Current status: <strong className="text-foreground">{overview?.project?.status}</strong></p>
        {isLeader && nextStatuses.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {nextStatuses.map((st) => (
              <Button key={st} size="sm" variant="outline" disabled={busy} leftIcon={<ArrowRight className="w-3.5 h-3.5" />} onClick={() => changeStatus(st)}>
                Move to {st.replace('_', ' ')}
              </Button>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{isLeader ? 'No further status transitions available.' : 'Only the project leader can change lifecycle status.'}</p>
        )}
      </div>

      {isLeader && (
        <div className="rounded-2xl border border-destructive/30 bg-card p-5 space-y-3">
          <h2 className="font-bold text-destructive">Danger Zone</h2>
          {overview?.project?.deleted_at ? (
            <Button size="sm" variant="outline" disabled={busy} leftIcon={<RotateCcw className="w-4 h-4" />} onClick={restore}>
              Restore Project
            </Button>
          ) : (
            <Button size="sm" variant="outline" disabled={busy} leftIcon={<Trash2 className="w-4 h-4" />} onClick={softDelete} className="text-destructive border-destructive/40 hover:bg-destructive/10">
              Move Project to Trash
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
