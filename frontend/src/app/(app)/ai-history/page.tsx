'use client';

import { useEffect, useState } from 'react';
import { Sparkles, Trash2, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';

export default function AiHistoryPage() {
  const [status, setStatus] = useState<any>(null);
  const [conversations, setConversations] = useState<any[]>([]);
  const [selected, setSelected] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const [st, list] = await Promise.all([api.platform.aiStatus(), api.platform.aiConversations()]);
    if (st.ok) setStatus(st);
    if (list.ok) setConversations(list.conversations || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const openConv = async (id: string) => {
    const res = await api.platform.aiConversation(id);
    if (res.ok) setSelected(res);
  };

  const deleteConv = async (id: string) => {
    const res = await api.platform.deleteAiConversation(id);
    if (res.ok) {
      if (selected?.conversation?.id === id) setSelected(null);
      load();
    }
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Sparkles className="w-6 h-6 text-primary" /> AI History</h1>
        {status && (
          <div className="text-xs text-muted-foreground rounded-xl border border-border bg-card px-3 py-2">
            Status: <strong className="text-foreground">{status.available ? 'Configured' : 'Not configured'}</strong> • Daily quota: {status.quota?.used ?? 0}/{status.quota?.limit ?? 0}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="space-y-2">
          {conversations.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No AI conversations yet.</div>
          ) : conversations.map((c) => (
            <div key={c.id} className="rounded-xl border border-border bg-card p-3 flex items-center justify-between gap-2">
              <button type="button" onClick={() => openConv(c.id)} className="text-left text-sm font-medium text-foreground truncate flex-1 hover:text-primary">{c.title}</button>
              <Button size="icon" variant="ghost" aria-label="Delete conversation" onClick={() => deleteConv(c.id)}><Trash2 className="w-4 h-4 text-destructive" /></Button>
            </div>
          ))}
        </div>
        <div className="md:col-span-2 rounded-2xl border border-border bg-card p-5 space-y-3 min-h-[240px]">
          {!selected ? (
            <p className="text-sm text-muted-foreground">Select a conversation to view its messages.</p>
          ) : (selected.messages || []).map((m: any) => (
            <div key={m.id} className={`rounded-xl p-3 text-sm ${m.role === 'user' ? 'bg-primary/10 text-foreground' : 'bg-muted text-foreground'}`}>
              <p className="text-[10px] uppercase font-bold text-muted-foreground mb-1">{m.role}</p>
              <p className="whitespace-pre-wrap">{m.content}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
