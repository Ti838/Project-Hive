'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, GraduationCap, Loader2, ShieldCheck, IdCard } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';

export default function MyUniversityPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [method, setMethod] = useState<'email' | 'manual'>('manual');
  const [email, setEmail] = useState('');
  const [studentId, setStudentId] = useState('');
  const [batch, setBatch] = useState('');
  const [idCardUrl, setIdCardUrl] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    const res = await api.universities.getMe();
    if (res.ok) {
      setData(res);
      setMethod(res.emailAvailable ? 'email' : 'manual');
    } else setError(res.error || 'Could not load affiliation.');
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true); setMessage(null); setError(null);
    const composedNote = [
      studentId.trim() ? `Student ID: ${studentId.trim()}` : '',
      batch.trim() ? `Batch/Semester: ${batch.trim()}` : '',
      idCardUrl.trim() ? `ID Card Link: ${idCardUrl.trim()}` : '',
      note.trim(),
    ].filter(Boolean).join('\n');

    const res = await api.universities.requestVerification(
      method === 'email' ? { method: 'email', email } : { method: 'manual', note: composedNote }
    );
    setSubmitting(false);
    if (res.ok) {
      setMessage(res.message);
      setStudentId(''); setBatch(''); setIdCardUrl(''); setNote('');
      load();
    } else setError(res.error || 'Verification request failed.');
  };

  if (loading) return <div className="p-10 flex items-center justify-center gap-2 text-muted-foreground"><Loader2 className="w-4 h-4 animate-spin" /> Loading...</div>;

  return (
    <div className="max-w-3xl mx-auto p-4 sm:p-6 space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2 text-foreground">
          <GraduationCap className="w-6 h-6 text-foreground" /> My University
        </h1>
        <p className="text-sm text-muted-foreground">
          Any email works to use ProjectHive. University verification is optional — verify with your campus email or Student ID card for a verified badge.
        </p>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
        {data?.university ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{data.university.name}</h2>
                <p className="text-sm text-muted-foreground">{data.university.country}{data.department ? ` • ${data.department.name}` : ''}</p>
              </div>
              {data.university_verified_at ? (
                <Badge variant="emerald"><CheckCircle2 className="w-3.5 h-3.5" /> Verified</Badge>
              ) : (
                <Badge variant="amber">Unverified</Badge>
              )}
            </div>
            {data.pendingVerification && (
              <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs text-muted-foreground">
                Pending {data.pendingVerification.method === 'manual' ? 'Student ID / manual review' : 'email verification'} submitted on {new Date(data.pendingVerification.created_at).toLocaleDateString()}.
              </div>
            )}
            {data.manages?.length > 0 && (
              <Link href="/institution"><Button variant="outline" size="sm">Open Institution Admin</Button></Link>
            )}
          </>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">You have not linked a university from the directory yet.</p>
            <Link href="/universities"><Button size="sm">Browse Universities</Button></Link>
          </div>
        )}
      </div>

      {data?.university && !data.university_verified_at && (
        <form onSubmit={handleVerify} className="rounded-2xl border border-border bg-card p-6 space-y-4">
          <h2 className="font-semibold flex items-center gap-2 text-foreground"><ShieldCheck className="w-5 h-5 text-foreground" /> Request Campus Verification</h2>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant={method === 'manual' ? 'primary' : 'outline'} leftIcon={<IdCard className="w-3.5 h-3.5" />} onClick={() => setMethod('manual')}>
              Student ID Card Review
            </Button>
            <Button type="button" size="sm" variant={method === 'email' ? 'primary' : 'outline'} onClick={() => setMethod('email')}>
              Institutional Email
            </Button>
          </div>

          {method === 'email' ? (
            <Input
              label="Institutional Email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@university.edu"
              helperText={data.emailAvailable ? 'We will send a confirmation link.' : 'Email delivery is not configured yet — use Student ID Card Review instead.'}
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input label="Student ID Number" required value={studentId} onChange={(e) => setStudentId(e.target.value)} placeholder="e.g. 2023-1-60-042" />
                <Input label="Batch / Semester" value={batch} onChange={(e) => setBatch(e.target.value)} placeholder="e.g. Spring 2026 / 3rd Year" />
              </div>
              <Input
                label="Student ID Card Image Link (optional)"
                type="url"
                value={idCardUrl}
                onChange={(e) => setIdCardUrl(e.target.value)}
                placeholder="https://drive.google.com/..."
                helperText="Never share sensitive national IDs — only campus student ID photo or enrollment proof."
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Additional Note</label>
                <textarea
                  rows={2}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full rounded-xl border border-input bg-background p-3 text-sm text-foreground focus:outline-none focus:border-primary"
                  placeholder="Department or extra enrollment info for your campus reviewer..."
                />
              </div>
            </div>
          )}

          {message && <p className="text-sm text-emerald-600 dark:text-emerald-400">{message}</p>}
          {error && <p className="text-sm text-destructive">{error}</p>}
          <Button type="submit" isLoading={submitting}>Submit Verification Request</Button>
        </form>
      )}
    </div>
  );
}
