'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2, Sparkles, Plus, CheckCircle2, FileText, FolderOpen, BarChart3, Calendar, Flag, Activity } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';

type Tab = 'overview' | 'board' | 'milestones' | 'calendar' | 'files' | 'docs' | 'activity' | 'analytics' | 'ai-plan';
const COLUMNS = ['todo', 'in_progress', 'review', 'done'] as const;

export default function ProjectWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('board');
  const [overview, setOverview] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [milestones, setMilestones] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<any>(null);
  const [files, setFiles] = useState<any[]>([]);
  const [docs, setDocs] = useState<any[]>([]);
  const [activity, setActivity] = useState<any[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newTask, setNewTask] = useState('');
  const [newMilestone, setNewMilestone] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocBody, setNewDocBody] = useState('');
  const [planGuidance, setPlanGuidance] = useState('');
  const [planDraft, setPlanDraft] = useState<any>(null);
  const [planStatus, setPlanStatus] = useState<string | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  const loadAll = useCallback(async () => {
    if (!id) return;
    setLoading(true); setError(null);
    const [ov, tk, ms] = await Promise.all([
      api.workspace.getOverview(id),
      api.workspace.listTasks(id),
      api.workspace.listMilestones(id),
    ]);
    if (!ov.ok) { setError(ov.error || 'Could not load workspace.'); setLoading(false); return; }
    setOverview(ov);
    if (tk.ok) setTasks(tk.tasks || []);
    if (ms.ok) setMilestones(ms.milestones || []);
    setLoading(false);
  }, [id]);

  useEffect(() => { loadAll(); }, [loadAll]);

  useEffect(() => {
    if (!id) return;
    if (tab === 'calendar') api.workspace.getCalendar(id).then((r) => r.ok && setCalendar(r));
    if (tab === 'files') api.workspace.listFiles(id).then((r) => r.ok && setFiles(r.files || []));
    if (tab === 'docs') api.workspace.listDocs(id).then((r) => r.ok && setDocs(r.docs || []));
    if (tab === 'activity') api.workspace.getActivity(id).then((r) => r.ok && setActivity(r.activity || []));
    if (tab === 'analytics') api.workspace.getAnalytics(id).then((r) => r.ok && setAnalytics(r));
  }, [id, tab]);

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const res = await api.workspace.createTask(id, { title: newTask.trim(), status: 'todo', priority: 'medium' });
    if (res.ok) { setNewTask(''); loadAll(); }
  };

  const moveTask = async (task: any, nextStatus: string) => {
    const res = await api.workspace.updateTask(id, task.id, { status: nextStatus, version: task.version });
    if (res.ok) loadAll();
    else setError(res.error || 'Task was modified by someone else. Reloaded.');
  };

  const addMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    const res = await api.workspace.createMilestone(id, { title: newMilestone.trim() });
    if (res.ok) { setNewMilestone(''); loadAll(); }
  };

  const addDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim()) return;
    const res = await api.workspace.createDoc(id, { title: newDocTitle.trim(), content: newDocBody });
    if (res.ok) {
      setNewDocTitle(''); setNewDocBody('');
      const r = await api.workspace.listDocs(id);
      if (r.ok) setDocs(r.docs || []);
    }
  };

  const generateDraft = async () => {
    setGeneratingPlan(true); setPlanStatus(null);
    const res = await api.platform.aiDraftPlan(id, planGuidance || undefined);
    setGeneratingPlan(false);
    if (res.ok) setPlanDraft(res);
    else setPlanStatus(res.error || 'AI is not configured or could not draft a plan.');
  };

  const approveDraft = async () => {
    if (!planDraft?.milestones) return;
    const res = await api.workspace.applyPlan(id, planDraft.milestones);
    if (res.ok) {
      setPlanStatus('Approved plan saved to workspace milestones and tasks.');
      setPlanDraft(null);
      loadAll();
    } else setPlanStatus(res.error || 'Could not save plan.');
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading workspace...</div>;
  if (error && !overview) return <div className="max-w-3xl mx-auto p-6 text-sm text-destructive">{error}</div>;

  const tabs: Array<[Tab, string]> = [
    ['overview', 'Overview'], ['board', 'Kanban'], ['milestones', 'Milestones'],
    ['calendar', 'Calendar'], ['files', 'Files'], ['docs', 'Docs'],
    ['activity', 'Activity'], ['analytics', 'Analytics'], ['ai-plan', 'AI Plan'],
  ];

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href={`/projects/${id}`} className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="w-3.5 h-3.5" /> Project Details
          </Link>
          <h1 className="text-2xl font-bold text-foreground mt-1">{overview?.project?.title || 'Project Workspace'}</h1>
        </div>
        <Badge variant="amber">{overview?.project?.status}</Badge>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-border pb-3">
        {tabs.map(([k, label]) => (
          <Button key={k} size="sm" variant={tab === k ? 'primary' : 'ghost'} onClick={() => setTab(k)}>{label}</Button>
        ))}
      </div>

      {error && <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

      {tab === 'overview' && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Tasks</p><p className="text-2xl font-bold text-foreground">{tasks.length}</p></div>
          <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Milestones</p><p className="text-2xl font-bold text-foreground">{milestones.length}</p></div>
          <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Done</p><p className="text-2xl font-bold text-foreground">{tasks.filter((t) => t.status === 'done').length}</p></div>
          <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Members</p><p className="text-2xl font-bold text-foreground">{overview?.members?.length ?? overview?.memberCount ?? 1}</p></div>
        </div>
      )}

      {tab === 'board' && (
        <div className="space-y-4">
          <form onSubmit={addTask} className="flex gap-2 max-w-lg">
            <Input value={newTask} onChange={(e) => setNewTask(e.target.value)} placeholder="Add a new task..." />
            <Button type="submit" size="sm" leftIcon={<Plus className="w-4 h-4" />}>Add</Button>
          </form>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {COLUMNS.map((col) => (
              <div
                key={col}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  const taskId = e.dataTransfer.getData('text/plain');
                  const found = tasks.find((t) => t.id === taskId);
                  if (found && found.status !== col) moveTask(found, col);
                }}
                className="rounded-2xl border border-border bg-muted/40 p-3 space-y-2.5 min-h-[220px]"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">{col.replace('_', ' ')}</span>
                  <Badge size="sm">{tasks.filter((t) => t.status === col).length}</Badge>
                </div>
                {tasks.filter((t) => t.status === col).map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    className="rounded-xl border border-border bg-card p-3 space-y-2 cursor-grab active:cursor-grabbing"
                  >
                    <p className="text-sm font-medium text-foreground">{t.title}</p>
                    <div className="flex items-center justify-between">
                      <Badge size="sm">{t.priority || 'medium'}</Badge>
                      <select aria-label="Move task" value={t.status} onChange={(e) => moveTask(t, e.target.value)} className="text-[11px] rounded-lg border border-input bg-background px-1.5 py-0.5 text-foreground">
                        {COLUMNS.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'milestones' && (
        <div className="space-y-4 max-w-2xl">
          <form onSubmit={addMilestone} className="flex gap-2">
            <Input value={newMilestone} onChange={(e) => setNewMilestone(e.target.value)} placeholder="New milestone title..." />
            <Button type="submit" size="sm">Add</Button>
          </form>
          {milestones.length === 0 ? <p className="text-sm text-muted-foreground">No milestones yet.</p> : milestones.map((m) => (
            <div key={m.id} className="rounded-xl border border-border bg-card p-4 flex items-center justify-between">
              <div className="flex items-center gap-2"><Flag className="w-4 h-4 text-primary" /><span className="font-medium text-foreground">{m.title}</span></div>
              <Badge size="sm">{m.status || 'planned'}</Badge>
            </div>
          ))}
        </div>
      )}

      {tab === 'calendar' && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-sm">
          <div className="flex items-center gap-2 font-bold text-foreground"><Calendar className="w-4 h-4 text-primary" /> Upcoming Items</div>
          {(calendar?.milestones || []).length === 0 && (calendar?.events || []).length === 0 ? (
            <p className="text-muted-foreground">No scheduled events or milestone dates yet.</p>
          ) : (
            <ul className="space-y-1.5 text-foreground">
              {(calendar?.milestones || []).map((m: any) => <li key={m.id}>Milestone: {m.title} ({m.due_date || 'unscheduled'})</li>)}
              {(calendar?.events || []).map((ev: any) => <li key={ev.id}>Event: {ev.title} ({ev.starts_at || ev.start_time})</li>)}
            </ul>
          )}
        </div>
      )}

      {tab === 'files' && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-sm">
          <div className="flex items-center gap-2 font-bold text-foreground"><FolderOpen className="w-4 h-4 text-primary" /> Project Files ({files.length})</div>
          {files.length === 0 ? <p className="text-muted-foreground">No files uploaded yet.</p> : files.map((f) => (
            <div key={f.id} className="flex items-center justify-between border-b border-border py-2 last:border-0">
              <span className="text-foreground">{f.file_name || f.name}</span>
              <span className="text-xs text-muted-foreground">{f.mime_type}</span>
            </div>
          ))}
        </div>
      )}

      {tab === 'docs' && (
        <div className="space-y-4 max-w-3xl">
          <form onSubmit={addDoc} className="rounded-2xl border border-border bg-card p-4 space-y-3">
            <Input value={newDocTitle} onChange={(e) => setNewDocTitle(e.target.value)} placeholder="Document title" />
            <textarea rows={3} value={newDocBody} onChange={(e) => setNewDocBody(e.target.value)} placeholder="Write notes or specs..." className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary" />
            <Button type="submit" size="sm" leftIcon={<FileText className="w-4 h-4" />}>Save Doc</Button>
          </form>
          {docs.length === 0 ? <p className="text-sm text-muted-foreground">No docs yet.</p> : docs.map((d) => (
            <div key={d.id} className="rounded-xl border border-border bg-card p-4 space-y-1">
              <h3 className="font-semibold text-foreground">{d.title}</h3>
              <p className="text-xs text-muted-foreground whitespace-pre-wrap">{d.content}</p>
            </div>
          ))}
        </div>
      )}

      {tab === 'activity' && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-sm">
          <div className="flex items-center gap-2 font-bold text-foreground"><Activity className="w-4 h-4 text-primary" /> Recent Activity</div>
          {activity.length === 0 ? <p className="text-muted-foreground">No activity recorded yet.</p> : activity.map((a) => (
            <div key={a.id} className="border-b border-border py-2 last:border-0 text-xs text-foreground">{a.action || a.event_type}</div>
          ))}
        </div>
      )}

      {tab === 'analytics' && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-foreground"><BarChart3 className="w-4 h-4 text-primary" /> Workspace Analytics</div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
            <div><p className="text-xs text-muted-foreground">Total Tasks</p><p className="font-bold text-xl text-foreground">{analytics?.total ?? 0}</p></div>
            <div><p className="text-xs text-muted-foreground">Completed</p><p className="font-bold text-xl text-foreground">{analytics?.completed ?? analytics?.byStatus?.done ?? 0}</p></div>
            <div><p className="text-xs text-muted-foreground">Overdue</p><p className="font-bold text-xl text-foreground">{analytics?.overdue ?? 0}</p></div>
            <div><p className="text-xs text-muted-foreground">Progress</p><p className="font-bold text-xl text-foreground">{analytics?.completionRate ?? 0}%</p></div>
          </div>
        </div>
      )}

      {tab === 'ai-plan' && (
        <div className="max-w-3xl space-y-4">
          <div className="rounded-2xl border border-border bg-card p-5 space-y-3">
            <h2 className="font-bold flex items-center gap-2 text-foreground"><Sparkles className="w-5 h-5 text-primary" /> AI Plan Draft</h2>
            <p className="text-xs text-muted-foreground">Drafts are NOT saved until you review and click Approve &amp; Save.</p>
            <Input value={planGuidance} onChange={(e) => setPlanGuidance(e.target.value)} placeholder="Optional guidance (timeline, priorities, constraints)..." />
            <Button size="sm" isLoading={generatingPlan} onClick={generateDraft}>Generate Draft Plan</Button>
            {planStatus && <p className="text-sm text-primary">{planStatus}</p>}
          </div>
          {planDraft && (
            <div className="rounded-2xl border border-primary/30 bg-card p-5 space-y-4">
              <p className="text-sm text-foreground">{planDraft.summary}</p>
              <div className="space-y-3">
                {(planDraft.milestones || []).map((m: any, idx: number) => (
                  <div key={idx} className="rounded-xl border border-border p-3 space-y-1">
                    <p className="font-semibold text-foreground">{m.title}</p>
                    <ul className="list-disc list-inside text-xs text-muted-foreground">
                      {(m.tasks || []).map((t: any, i: number) => <li key={i}>{t.title}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <Button size="sm" leftIcon={<CheckCircle2 className="w-4 h-4" />} onClick={approveDraft}>Approve &amp; Save to Workspace</Button>
                <Button size="sm" variant="outline" onClick={() => setPlanDraft(null)}>Discard Draft</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
