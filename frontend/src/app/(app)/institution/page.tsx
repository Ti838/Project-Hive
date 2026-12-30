'use client';

import { useEffect, useState } from 'react';
import { Building2, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';

export default function InstitutionAdminPage() {
  const [managed, setManaged] = useState<any[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [dashboard, setDashboard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.universities.getMe().then((res) => {
      if (res.ok && res.manages?.length) {
        setManaged(res.manages);
        setSelectedId(res.manages[0].id);
      } else {
        setError('You do not currently manage any institution.');
      }
      setLoading(false);
    });
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    api.universities.getInstitutionDashboard(selectedId).then((res) => {
      if (res.ok) setDashboard(res);
      else setError(res.error || 'Could not load institution dashboard.');
    });
  }, [selectedId]);

  const handleReview = async (verificationId: string, decision: 'approve' | 'reject') => {
    const res = await api.universities.reviewVerification(selectedId, verificationId, decision);
    if (res.ok) {
      const next = await api.universities.getInstitutionDashboard(selectedId);
      if (next.ok) setDashboard(next);
    }
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;
  if (error) return <div className="max-w-3xl mx-auto p-6 rounded-2xl border border-border bg-card text-sm text-muted-foreground">{error}</div>;

  return (
    <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground"><Building2 className="w-6 h-6 text-primary" /> Institution Admin</h1>
        {managed.length > 1 && (
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="h-10 rounded-xl border border-input bg-background px-3 text-sm text-foreground">
            {managed.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
      </div>

      {dashboard && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              ['Members', dashboard.stats?.members ?? 0],
              ['Verified', dashboard.stats?.verified ?? 0],
              ['Projects', dashboard.stats?.projects ?? 0],
              ['Completed', dashboard.stats?.completed ?? 0],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground">{label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{value}</p>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h2 className="text-lg font-bold text-foreground">Pending Verifications</h2>
            {(dashboard.pendingVerifications || []).length === 0 ? (
              <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">No pending manual verification requests.</div>
            ) : (
              <div className="space-y-3">
                {dashboard.pendingVerifications.map((v: any) => (
                  <div key={v.id} className="rounded-xl border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{v.user?.first_name} {v.user?.last_name} <span className="text-xs text-muted-foreground">({v.user?.email})</span></p>
                      <p className="text-xs text-muted-foreground mt-1">{v.note}</p>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" onClick={() => handleReview(v.id, 'approve')}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => handleReview(v.id, 'reject')}>Reject</Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
