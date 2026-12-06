'use client';

import Link from 'next/link';
import { UserX } from 'lucide-react';

export function ProfileLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="p-6 max-w-lg mx-auto text-center py-20">
      <div className="w-16 h-16 rounded-2xl bg-destructive/10 text-destructive flex items-center justify-center mx-auto mb-4">
        <UserX className="w-8 h-8" />
      </div>
      <h1 className="text-xl font-bold mb-2">Failed to Load Profile</h1>
      <p className="text-sm text-muted-foreground mb-6">{message}</p>
      <button
        onClick={onRetry}
        className="px-5 py-2.5 bg-primary text-primary-foreground text-sm font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-sm tap-press cursor-pointer"
      >
        Try Again
      </button>
    </div>
  );
}

export function ProfileNotFound() {
  return (
    <div className="p-6 max-w-lg mx-auto text-center py-20">
      <div className="w-16 h-16 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
        <UserX className="w-8 h-8" />
      </div>
      <h1 className="text-xl font-bold mb-2">Student Profile Not Found</h1>
      <p className="text-sm text-muted-foreground mb-6">
        The profile you are looking for does not exist, was removed, or the link is invalid.
      </p>
      <div className="flex gap-3 justify-center">
        <Link
          href="/people"
          className="px-4 py-2 bg-primary text-primary-foreground text-sm font-semibold rounded-xl hover:bg-primary/90 transition-colors shadow-xs"
        >
          Discover Teammates
        </Link>
        <Link
          href="/dashboard"
          className="px-4 py-2 border border-border text-sm font-medium rounded-xl hover:bg-accent transition-colors"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
