'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, GraduationCap, Loader2, ShieldCheck } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

export default function MyUniversityPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<'email' | 'manual'>('email');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await api.universities.getMe();
    if (res.ok) setData(res);
    else setError(res.error || 'Could not load affiliation.');
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true); setMessage(null); setError(null);
    const res = await api.universities.requestVerification(
      method === 'email' ? { method: 'email', email } : { method: 'manual', note }
    );
    setSubmitting(false);
    if (res.ok) { setMessage(res.message); load(); }
    else setError(res.error || 'Verification request failed.');
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <h1 className="text-2xl font-bold flex items-center gap-2 text-foreground">
        <GraduationCap className="w-6 h-6 text-primary" /> My University
      </h1>

      <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
        {data?.university ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-foreground">{data.university.name}</h2>
                <p className="text-sm text-muted-foreground">{data.university.country}{data.department ? ` • ${data.department.name}` : ''}</p>
              </div>
              {data.university_verified_at ? (
                <Badge variant="emerald"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</Badge>
              ) : (
                <Badge variant="amber">Unverified</Badge>
              )}
            </div>
            {data.manages?.length > 0 && (
              <Link href="/institution"><Button variant="outline" size="sm">Open Institution Admin</Button></Link>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">You have not selected a university from the directory yet.</p>
            <Link href="/universities"><Button size="sm">Browse Universities</Button></Link>
          </div>
        )}
      </div>

      {data?.university && !data.university_verified_at && (
        <form onSubmit={handleVerify} className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <h2 className="font-bold flex items-center gap-2 text-foreground"><ShieldCheck className="w-5 h-5 text-primary" /> Request Verification</h2>
          <div className="flex gap-2">
            <Button size="sm" variant={method === 'email' ? 'primary' : 'outline'} onClick={() => setMethod('email')}>Institutional Email</Button>
            <Button size="sm" variant={method === 'manual' ? 'primary' : 'outline'} onClick={() => setMethod('manual')}>Manual Review</Button>
          </div>
          {method === 'email' ? (
            <Input label="Institutional Email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@university.edu" helperText={data.emailAvailable ? 'We will send a confirmation link.' : 'Email is not configured on this server; use manual review.'} />
          ) : (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Enrollment Details</label>
              <textarea required minLength={10} rows={3} value={note} onChange={(e) => setNote(e.target.value)} className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary" placeholder="Explain how an institution admin can confirm your enrollment..." />
            </div>
          )}
          {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" isLoading={submitting}>Submit Request</Button>
        </form>
      )}
    </div>
  );
}
