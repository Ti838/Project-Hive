'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, FolderPlus } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

const CATEGORIES = ['Web Development', 'Mobile Development', 'Artificial Intelligence', 'Machine Learning', 'Data Science', 'Cybersecurity', 'IoT', 'Robotics', 'Research', 'Design', 'Other'];

export default function NewProjectPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Web Development');
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [status, setStatus] = useState<'idea' | 'published' | 'team_formation' | 'active'>('team_formation');
  const [maxMembers, setMaxMembers] = useState(5);
  const [skills, setSkills] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);
    const res = await api.projects.create({
      title, summary, description, category, visibility, status, maxMembers,
      lookingForMembers: true,
      requiredSkills: skills.split(',').map((s) => s.trim()).filter(Boolean),
    } as any);
    setSaving(false);
    const createdId = (res as any)?.project?.id || (res as any)?.id;
    if (res.ok && createdId) router.push(`/projects/${createdId}`);
    else setError(res.error || 'Could not create project.');
  };

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <Link href="/projects" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="w-4 h-4" /> Back to projects
      </Link>
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><FolderPlus className="w-6 h-6 text-primary" /> Create Project</h1>
      <form onSubmit={onSubmit} className="rounded-2xl border border-border bg-card p-6 space-y-4">
        <Input label="Project Title" required minLength={3} value={title} onChange={(e) => setTitle(e.target.value)} />
        <Input label="Short Summary" value={summary} onChange={(e) => setSummary(e.target.value)} />
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Description</label>
          <textarea required rows={4} value={description} onChange={(e) => setDescription(e.target.value)} className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Category</label>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Status</label>
            <select value={status} onChange={(e) => setStatus(e.target.value as any)} className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              <option value="idea">Idea</option>
              <option value="published">Published</option>
              <option value="team_formation">Team Formation</option>
              <option value="active">Active</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Visibility</label>
            <select value={visibility} onChange={(e) => setVisibility(e.target.value as any)} className="w-full h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground">
              <option value="public">Public</option>
              <option value="private">Private</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Max Team Size" type="number" min={2} max={20} value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value) || 5)} />
          <Input label="Required Skills (comma separated)" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="TypeScript, Next.js, Postgres" />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Link href="/projects"><Button variant="outline">Cancel</Button></Link>
          <Button type="submit" isLoading={saving}>Create Project</Button>
        </div>
      </form>
    </div>
  );
}
