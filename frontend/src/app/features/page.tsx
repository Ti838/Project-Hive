import Link from 'next/link';
import { Button } from '@/components/ui/Button';

const FEATURES = [
  ['Project Lifecycle & Team Formation', 'Publish projects, review applications with skill matching, send invitations, and enforce team capacity atomically.'],
  ['Structured Workspace', 'Drag-and-drop Kanban board with optimistic concurrency, milestones, dependencies, calendar, files, docs, activity, and analytics.'],
  ['University Directory', 'Search institutions, verify student affiliation via email or manual review, and manage departments from an institution console.'],
  ['Realtime Collaboration', 'Authorized Socket.IO team and direct messaging, live notifications with de-duplication, and LiveKit audio/video calls.'],
  ['Optional AI Assistant', 'Draft plans saved only after human approval, conversation history, and daily quota enforcement when keys are configured.'],
  ['Security & Governance', 'Live session and ban checks, rotating hashed refresh tokens, central role-permission policies, and account deletion that preserves shared work.'],
];

export default function FeaturesPage() {
  return (
    <main className="max-w-5xl mx-auto px-6 py-16 space-y-10">
      <div className="space-y-3">
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground">Features</h1>
        <p className="text-muted-foreground">Built for real student teams and universities.</p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {FEATURES.map(([title, desc]) => (
          <div key={title} className="rounded-2xl border border-border bg-card p-6 space-y-2">
            <h2 className="font-bold text-foreground">{title}</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
          </div>
        ))}
      </div>
      <Link href="/register"><Button>Create Free Account</Button></Link>
    </main>
  );
}
