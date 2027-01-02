'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { CheckCircle2, AlertCircle, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/Button';

function ConfirmInner() {
  const token = useSearchParams().get('token') || '';
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      setMessage('Missing verification token.');
      return;
    }
    api.universities.confirmVerification(token).then((res) => {
      if (res.ok) { setStatus('ok'); setMessage(res.message || 'Your university affiliation is verified.'); }
      else { setStatus('error'); setMessage(res.error || 'This link is invalid or expired.'); }
    });
  }, [token]);

  return (
    <div className="max-w-md mx-auto mt-16 rounded-2xl border border-border bg-card p-5 sm:p-8 text-center space-y-4">
      {status === 'loading' && <Loader2 className="w-8 h-8 animate-spin text-primary mx-auto" />}
      {status === 'ok' && <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />}
      {status === 'error' && <AlertCircle className="w-10 h-10 text-destructive mx-auto" />}
      <h1 className="text-xl font-bold text-foreground">
        {status === 'loading' ? 'Confirming verification...' : status === 'ok' ? 'University Verified' : 'Verification Failed'}
      </h1>
      <p className="text-sm text-muted-foreground">{message}</p>
      <Link href="/university"><Button size="sm">Go to My University</Button></Link>
    </div>
  );
}

export default function ConfirmUniversityPage() {
  return <Suspense fallback={<div className="p-10 text-center text-muted-foreground">Loading...</div>}><ConfirmInner /></Suspense>;
}
