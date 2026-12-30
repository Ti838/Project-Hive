import Link from 'next/link';
import { Button } from '@/components/ui/Button';

export default function AboutPage() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-16 space-y-6">
      <h1 className="text-4xl font-extrabold tracking-tight text-foreground">About ProjectHive</h1>
      <p className="text-base text-muted-foreground leading-relaxed">
        ProjectHive is a student collaboration platform for forming project teams, managing milestones and tasks, connecting across universities, and shipping real academic and engineering work together.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/register"><Button>Get Started</Button></Link>
        <Link href="/features"><Button variant="outline">Explore Features</Button></Link>
      </div>
    </main>
  );
}
