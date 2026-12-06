'use client';

// Student Sign-In route rendering the unified sliding AuthPortal.

import { AuthPortal } from '@/features/auth/components/AuthPortal';

export default function LoginPage() {
  return <AuthPortal initialMode="signin" />;
}
