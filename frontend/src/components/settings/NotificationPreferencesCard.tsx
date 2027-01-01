'use client';

import { useEffect, useState } from 'react';
import { Bell, Mail, Loader2, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';

interface PrefCategory {
  id: string;
  label: string;
  inApp: boolean;
  email: boolean;
}

export function NotificationPreferencesCard() {
  const [categories, setCategories] = useState<PrefCategory[]>([]);
  const [emailAvailable, setEmailAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api.platform.getNotificationPrefs().then((res) => {
      if (!active) return;
      if (res.ok) {
        setCategories(res.categories || []);
        setEmailAvailable(Boolean(res.emailAvailable));
      } else {
        setError(res.error || 'Could not load notification preferences.');
      }
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const toggle = (id: string, field: 'inApp' | 'email') => {
    setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, [field]: !c[field] } : c)));
    setStatus(null);
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    setStatus(null);
    const muted = categories.filter((c) => !c.inApp).map((c) => c.id);
    const email = categories.filter((c) => c.email).map((c) => c.id);
    const res = await api.platform.updateNotificationPrefs({ muted, email });
    setSaving(false);
    if (res.ok) setStatus('Preferences saved.');
    else setError(res.error || 'Could not save preferences.');
  };

  return (
    <div className="bg-card border border-border/60 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold text-base flex items-center gap-2 text-foreground">
            <Bell className="w-4 h-4 text-primary" /> Notification Categories
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Choose which alerts appear in-app or arrive by email.
            {!emailAvailable && ' Email delivery is not yet configured on the server.'}
          </p>
        </div>
        <Button size="sm" isLoading={saving} disabled={loading || categories.length === 0} onClick={save}>
          Save Preferences
        </Button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-xs text-muted-foreground py-4">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading categories...
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
      {status && (
        <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5" /> {status}
        </p>
      )}

      {!loading && categories.length > 0 && (
        <div className="divide-y divide-border/60 border border-border/60 rounded-2xl overflow-hidden">
          {categories.map((cat) => (
            <div key={cat.id} className="flex flex-wrap items-center justify-between gap-3 p-4 bg-muted/20">
              <span className="text-sm font-medium text-foreground">{cat.label}</span>
              <div className="flex items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 cursor-pointer text-foreground">
                  <input
                    type="checkbox"
                    checked={cat.inApp}
                    onChange={() => toggle(cat.id, 'inApp')}
                    className="rounded border-input accent-primary"
                  />
                  In-app
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={cat.email}
                    disabled={!emailAvailable}
                    onChange={() => toggle(cat.id, 'email')}
                    className="rounded border-input accent-primary disabled:opacity-50"
                  />
                  <Mail className="w-3.5 h-3.5" /> Email
                </label>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
