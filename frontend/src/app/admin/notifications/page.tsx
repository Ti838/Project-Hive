'use client';

import { useEffect, useState } from 'react';
import { Bell, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';

export default function AdminNotificationsHealthPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.platform.adminNotificationHealth().then((res) => {
      if (res.ok) setData(res);
      else setError(res.error || 'Could not load notification health.');
      setLoading(false);
    });
  }, []);

  if (loading) return <div className="p-8 flex items-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error) return <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">{error}</div>;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Bell className="w-6 h-6 text-primary" /> Notification Delivery Health</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Email Configured</p><p className="text-xl font-bold text-foreground">{data?.emailConfigured ? 'Yes' : 'No'}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Pending</p><p className="text-2xl font-bold text-foreground">{data?.counts?.pending ?? data?.pending ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Sent</p><p className="text-2xl font-bold text-foreground">{data?.counts?.sent ?? data?.sent ?? 0}</p></div>
        <div className="rounded-2xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Failed</p><p className="text-2xl font-bold text-foreground">{data?.counts?.failed ?? data?.failed ?? 0}</p></div>
      </div>
    </div>
  );
}
