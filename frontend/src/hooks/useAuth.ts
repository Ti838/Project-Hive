'use client';
// ─── useAuth — Authentication Guard Hook ──────────────────────────────────────

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store';
import { api } from '@/lib/api';

/** Redirect to /login if not authenticated. Returns current user. */
export function useAuth(redirectTo = '/login') {
  const { user, isAuthenticated, isLoading, logout } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;
    if (!isAuthenticated) {
      router.replace(redirectTo);
      return;
    }

    let isActive = true;

    const validateUser = async () => {
      try {
        const res = await api.users.me();
        if (!isActive) return;

        if (!res.ok || res.error) {
          logout();
          router.replace(redirectTo);
        }
      } catch (error) {
        if (!isActive) return;
        console.error('Failed to re-validate authenticated user.', error);
        logout();
        router.replace(redirectTo);
      }
    };

    void validateUser();

    return () => {
      isActive = false;
    };
  }, [isAuthenticated, isLoading, logout, redirectTo, router]);

  return { user, isAuthenticated, isLoading };
}

/** Redirect to /dashboard if already authenticated (for login/register pages). */
export function useGuestOnly(redirectTo = '/dashboard') {
  const { isAuthenticated, isLoading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      router.replace(redirectTo);
    }
  }, [isAuthenticated, isLoading, redirectTo, router]);

  return { isLoading };
}
