'use client';

// Student Registration route rendering the unified sliding AuthPortal.

import { AuthPortal } from '@/features/auth/components/AuthPortal';

export default function RegisterPage() {
  return <AuthPortal initialMode="signup" />;
}
