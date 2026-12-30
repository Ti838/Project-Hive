import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function ContactPage() {
  return (
    <main className="max-w-3xl mx-auto px-6 py-16 space-y-6">
      <h1 className="text-4xl font-extrabold tracking-tight text-foreground">Contact &amp; Support</h1>
      <p className="text-muted-foreground leading-relaxed">
        Signed-in users can open and track support tickets directly from the Help Center.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/help"><Button>Open Help Center</Button></Link>
        <Link href="/login"><Button variant="outline">Sign In</Button></Link>
      </div>
    </main>
  );
}
