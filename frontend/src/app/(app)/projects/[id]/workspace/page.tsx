'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft, Loader2, Sparkles, Plus, CheckCircle2, FileText, FolderOpen,
  BarChart3, Calendar, Flag, Activity, Upload, Download, Trash2, MessageSquare, X,
} from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { WorkspaceTeamTab, WorkspaceSettingsTab } from '@/components/workspace/WorkspaceTeamSettingsTabs';

type Tab = 'overview' | 'board' | 'milestones' | 'calendar' | 'team' | 'files' | 'docs' | 'activity' | 'analytics' | 'ai-plan' | 'settings';
const COLUMNS = ['todo', 'in_progress', 'review', 'done'] as const;

export default function ProjectWorkspacePage() {
  const { id } = useParams<{ id: string }>();
  const fileInputRef = useRef<HTMLInputElement>(null);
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
  const [newEventTitle, setNewEventTitle] = useState('');
  const [newEventStart, setNewEventStart] = useState('');
  const [newEventKind, setNewEventKind] = useState<'event' | 'meeting'>('meeting');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [planGuidance, setPlanGuidance] = useState('');
  const [planDraft, setPlanDraft] = useState<any>(null);
  const [planStatus, setPlanStatus] = useState<string | null>(null);
  const [generatingPlan, setGeneratingPlan] = useState(false);

  // Task detail modal state
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [taskDetail, setTaskDetail] = useState<{ task: any; comments: any[]; history: any[]; files: any[] } | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedTaskId) {
        setSelectedTaskId(null);
        setTaskDetail(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedTaskId]);

  const openTaskDetail = async (taskId: string) => {
    setSelectedTaskId(taskId);
    setLoadingDetail(true);
    setTaskDetail(null);
    setCommentText('');
    const res = await api.workspace.getTaskDetail(id, taskId);
    setLoadingDetail(false);
    if (res.ok) setTaskDetail({ task: res.task, comments: res.comments || [], history: res.history || [], files: res.files || [] });
    else setError(res.error || 'Could not load task details.');
  };

  const addTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const res = await api.workspace.createTask(id, { title: newTask.trim(), status: 'todo', priority: 'medium' });
    if (res.ok) { setNewTask(''); loadAll(); }
    else setError(res.error || 'Could not create task.');
  };

  const moveTask = async (task: any, nextStatus: string) => {
    const res = await api.workspace.updateTask(id, task.id, { status: nextStatus, version: task.version });
    if (res.ok) loadAll();
    else { setError(res.error || 'Task was modified by someone else. Reloaded.'); loadAll(); }
  };

  const handleDeleteTask = async (taskId: string) => {
    const res = await api.workspace.deleteTask(id, taskId);
    if (res.ok) {
      setSelectedTaskId(null);
      setTaskDetail(null);
      loadAll();
    } else setError(res.error || 'Could not delete task.');
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskId || !commentText.trim()) return;
    setPostingComment(true);
    const res = await api.workspace.addComment(id, selectedTaskId, commentText.trim());
    setPostingComment(false);
    if (res.ok) {
      setCommentText('');
      openTaskDetail(selectedTaskId);
    } else setError(res.error || 'Could not post comment.');
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!selectedTaskId) return;
    const res = await api.workspace.deleteComment(id, selectedTaskId, commentId);
    if (res.ok) openTaskDetail(selectedTaskId);
    else setError(res.error || 'Could not delete comment.');
  };

  const addMilestone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMilestone.trim()) return;
    const res = await api.workspace.createMilestone(id, { title: newMilestone.trim() });
    if (res.ok) { setNewMilestone(''); loadAll(); }
    else setError(res.error || 'Could not create milestone.');
  };

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEventTitle.trim() || !newEventStart) return;
    setError(null);
    const iso = new Date(newEventStart).toISOString();
    const res = await api.workspace.createEvent(id, { title: newEventTitle.trim(), kind: newEventKind, startsAt: iso });
    if (res.ok) {
      setNewEventTitle('');
      setNewEventStart('');
      const r = await api.workspace.getCalendar(id);
      if (r.ok) setCalendar(r);
    } else setError(res.error || 'Could not schedule event.');
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError('Files can be up to 10 MB.');
      e.target.value = '';
      return;
    }
    setUploadingFile(true);
    setError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
      const mimeType = file.type || (file.name.endsWith('.md') ? 'text/markdown' : 'text/plain');
      const res = await api.workspace.uploadFile(id, { fileName: file.name, mimeType, dataBase64: base64 });
      if (res.ok) {
        const r = await api.workspace.listFiles(id);
        if (r.ok) setFiles(r.files || []);
      } else {
        setError(res.error || 'Could not upload file.');
      }
    } catch {
      setError('Failed to upload file.');
    } finally {
      setUploadingFile(false);
      e.target.value = '';
    }
  };

  const handleDownloadFile = async (fileId: string) => {
    const res = await api.workspace.getFileLink(id, fileId);
    if (res.ok && res.url) window.open(res.url, '_blank', 'noopener,noreferrer');
    else setError(res.error || 'Could not generate download link.');
  };

  const handleDeleteFile = async (fileId: string) => {
    const res = await api.workspace.deleteFile(id, fileId);
    if (res.ok) setFiles((prev) => prev.filter((f) => f.id !== fileId));
    else setError(res.error || 'Could not delete file.');
  };

  const addDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocTitle.trim()) return;
    const res = await api.workspace.createDoc(id, { title: newDocTitle.trim(), content: newDocBody });
    if (res.ok) {
      setNewDocTitle(''); setNewDocBody('');
      const r = await api.workspace.listDocs(id);
      if (r.ok) setDocs(r.docs || []);
    } else setError(res.error || 'Could not save document.');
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
    ['team', 'Team'], ['activity', 'Activity'], ['analytics', 'Analytics'], ['ai-plan', 'AI Plan'], ['settings', 'Settings'],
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

      <div className="flex flex-nowrap sm:flex-wrap overflow-x-auto no-scrollbar gap-1.5 border-b border-border pb-3 -mx-1 px-1">
        {tabs.map(([k, label]) => (
          <Button key={k} size="sm" variant={tab === k ? 'primary' : 'ghost'} onClick={() => setTab(k)} className="shrink-0">{label}</Button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive flex items-center justify-between gap-2">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Dismiss error" className="hover:opacity-75"><X className="w-3.5 h-3.5" /></button>
        </div>
      )}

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
                    className="rounded-xl border border-border bg-card p-3 space-y-2 cursor-grab active:cursor-grabbing hover:border-primary/40 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openTaskDetail(t.id)}
                      className="text-left text-sm font-medium text-foreground hover:text-primary w-full cursor-pointer"
                    >
                      {t.title}
                    </button>
                    <div className="flex items-center justify-between gap-2">
                      <Badge size="sm">{t.priority || 'medium'}</Badge>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openTaskDetail(t.id)}
                          aria-label="Open task comments"
                          className="text-muted-foreground hover:text-primary cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                        </button>
                        <select aria-label="Move task" value={t.status} onChange={(e) => moveTask(t, e.target.value)} className="text-[11px] rounded-lg border border-input bg-background px-1.5 py-0.5 text-foreground">
                          {COLUMNS.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}
                        </select>
                      </div>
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
        <div className="space-y-4 max-w-3xl">
          <form onSubmit={addEvent} className="rounded-2xl border border-border bg-card p-4 flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-[180px]">
              <label className="text-xs text-muted-foreground block mb-1">Event title</label>
              <Input value={newEventTitle} onChange={(e) => setNewEventTitle(e.target.value)} placeholder="Sprint review meeting..." />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Date &amp; time</label>
              <input
                type="datetime-local"
                value={newEventStart}
                onChange={(e) => setNewEventStart(e.target.value)}
                required
                className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="text-xs text-muted-foreground block mb-1">Type</label>
              <select
                value={newEventKind}
                onChange={(e) => setNewEventKind(e.target.value as 'event' | 'meeting')}
                className="h-10 rounded-xl border border-input bg-background px-3 text-xs text-foreground"
              >
                <option value="meeting">Meeting</option>
                <option value="event">Event</option>
              </select>
            </div>
            <Button type="submit" size="sm" leftIcon={<Plus className="w-4 h-4" />}>Schedule</Button>
          </form>

          <div className="rounded-2xl border border-border bg-card p-5 space-y-2 text-sm">
            <div className="flex items-center gap-2 font-bold text-foreground"><Calendar className="w-4 h-4 text-primary" /> Upcoming Items</div>
            {(calendar?.milestones || []).length === 0 && (calendar?.events || []).length === 0 ? (
              <p className="text-muted-foreground">No scheduled events or milestone dates yet.</p>
            ) : (
              <ul className="space-y-1.5 text-foreground">
                {(calendar?.milestones || []).map((m: any) => <li key={m.id}>Milestone: {m.title} ({m.due_date || 'unscheduled'})</li>)}
                {(calendar?.events || []).map((ev: any) => (
                  <li key={ev.id}>
                    {ev.kind === 'meeting' ? 'Meeting' : 'Event'}: {ev.title} ({new Date(ev.starts_at || ev.start_time).toLocaleString()})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {tab === 'files' && (
        <div className="rounded-2xl border border-border bg-card p-5 space-y-4 text-sm max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-bold text-foreground"><FolderOpen className="w-4 h-4 text-primary" /> Project Files ({files.length})</div>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".png,.jpg,.jpeg,.webp,.pdf,.zip,.txt,.md"
                onChange={handleUploadFile}
                className="hidden"
              />
              <Button size="sm" isLoading={uploadingFile} leftIcon={<Upload className="w-4 h-4" />} onClick={() => fileInputRef.current?.click()}>
                Upload File
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Allowed: PNG, JPEG, WebP, PDF, ZIP, TXT, Markdown (max 10 MB).</p>
          {files.length === 0 ? <p className="text-muted-foreground">No files uploaded yet.</p> : files.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3 border-b border-border py-2.5 last:border-0">
              <div className="min-w-0">
                <p className="text-foreground font-medium truncate">{f.file_name || f.name}</p>
                <p className="text-xs text-muted-foreground">{f.mime_type} {f.size_bytes ? `• ${(f.size_bytes / 1024).toFixed(1)} KB` : ''}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button size="sm" variant="ghost" onClick={() => handleDownloadFile(f.id)} aria-label="Download file">
                  <Download className="w-4 h-4" />
                </Button>
                <Button size="sm" variant="ghost" onClick={() => handleDeleteFile(f.id)} aria-label="Delete file" className="text-destructive hover:text-destructive">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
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

      {tab === 'team' && (
        <WorkspaceTeamTab projectId={id} overview={overview} onReload={loadAll} onError={setError} />
      )}

      {tab === 'settings' && (
        <WorkspaceSettingsTab projectId={id} overview={overview} onReload={loadAll} onError={setError} />
      )}

      {selectedTaskId && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Task details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={() => { setSelectedTaskId(null); setTaskDetail(null); }}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] overflow-y-auto rounded-2xl border border-border bg-card p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {loadingDetail ? (
              <div className="py-10 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading task...
              </div>
            ) : taskDetail ? (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-foreground">{taskDetail.task.title}</h2>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge size="sm">{String(taskDetail.task.status || '').replace('_', ' ')}</Badge>
                      <Badge size="sm">{taskDetail.task.priority || 'medium'}</Badge>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" onClick={() => handleDeleteTask(taskDetail.task.id)} aria-label="Delete task" className="text-destructive hover:text-destructive">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => { setSelectedTaskId(null); setTaskDetail(null); }} aria-label="Close modal">
                      <X className="w-4 h-4" />
                    </Button>
                  </div>
                </div>

                {taskDetail.task.description && (
                  <p className="text-sm text-muted-foreground whitespace-pre-wrap">{taskDetail.task.description}</p>
                )}

                <div className="border-t border-border pt-4 space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    Comments ({taskDetail.comments.length})
                  </h3>
                  {taskDetail.comments.length === 0 ? (
                    <p className="text-xs text-muted-foreground">No comments yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {taskDetail.comments.map((c: any) => (
                        <div key={c.id} className="rounded-xl border border-border bg-muted/30 p-3 text-xs space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-foreground">
                              {c.author ? `${c.author.first_name || ''} ${c.author.last_name || ''}`.trim() || 'Member' : 'Member'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteComment(c.id)}
                              aria-label="Delete comment"
                              className="text-muted-foreground hover:text-destructive cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                          <p className="text-foreground/90 whitespace-pre-wrap">{c.content}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  <form onSubmit={handleAddComment} className="flex gap-2 pt-1">
                    <Input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Write a comment..." />
                    <Button type="submit" size="sm" isLoading={postingComment}>Post</Button>
                  </form>
                </div>
              </>
            ) : (
              <p className="text-sm text-destructive">Could not load task details.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
