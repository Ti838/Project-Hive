'use client';

import { useEffect, useState } from 'react';
import { Megaphone, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function AdminAnnouncementsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    const res = await api.platform.adminAnnouncements();
    if (res.ok) setItems(res.announcements || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const res = await api.platform.createAnnouncement({ title, message: body, audience: 'all' });
    setSaving(false);
    if (res.ok) { setTitle(''); setBody(''); load(); }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Megaphone className="w-6 h-6 text-primary" /> Announcements</h1>
      <form onSubmit={submit} className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <Input label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea required rows={3} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write announcement message..." className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary" />
        <Button type="submit" size="sm" isLoading={saving}>Publish Announcement</Button>
      </form>
      {loading ? <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /> : items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No announcements yet.</p>
      ) : items.map((a) => (
        <div key={a.id} className="rounded-xl border border-border bg-card p-4">
          <p className="font-semibold text-foreground">{a.title}</p>
          <p className="text-xs text-muted-foreground mt-1">{a.message || a.body}</p>
        </div>
      ))}
    </div>
  );
}
