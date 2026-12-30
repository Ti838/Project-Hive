'use client';

import { useEffect, useState } from 'react';
import { Sparkles, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';

export default function AdminAiUsagePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.platform.adminAiUsage().then((res) => {
      if (res.ok) setData(res);
      else setError(res.error || 'Could not load AI usage.');
      setLoading(false);
    });
  }, []);

  if (loading) return <div className="p-8 flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error) return <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Sparkles className="w-6 h-6 text-primary" /> AI Usage</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Total Requests</p><p className="text-2xl font-bold text-foreground">{data?.total ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Successful</p><p className="text-2xl font-bold text-foreground">{data?.succeeded ?? data?.success ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Errors</p><p className="text-2xl font-bold text-foreground">{data?.failed ?? data?.errors ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Daily Quota</p><p className="text-2xl font-bold text-foreground">{data?.dailyQuota ?? 100}</p></div>
      </div>
    </div>
  );
}
