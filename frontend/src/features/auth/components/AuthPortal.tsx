'use client';

// Unified sliding student authentication portal (Sign In <-> Sign Up) without route reloads or card height jumps.

import { useState, useMemo, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Eye,
  EyeOff,
  ArrowLeft,
  Lock,
  Mail,
  User,
  Sparkles,
  Users,
  Video,
  ShieldCheck,
  AlertCircle,
  GraduationCap,
  ArrowRight,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { getExactDeviceDetails } from '@/lib/deviceFingerprint';
import { LegalModal } from '@/components/legal/LegalModal';
import { BrandLogo } from '@/components/brand';
import { useBrandStore } from '@/lib/brandConfig';
import { RegisterBrandPanel } from './RegisterBrandPanel';
import { RegisterVerificationPending } from './RegisterVerificationPending';
import { UniversityPicker } from './UniversityPicker';

export type AuthMode = 'signin' | 'signup';

interface AuthPortalProps {
  initialMode?: AuthMode;
}

const loginSchema = z.object({
  email: z.string().email('Please enter a valid university or personal email'),
  password: z.string().min(1, 'Password is required'),
  remember: z.boolean().optional(),
});

const registerSchema = z
  .object({
    first_name: z.string().min(2, 'First name must be at least 2 characters'),
    last_name: z.string().min(2, 'Last name must be at least 2 characters'),
    email: z.string().email('Please enter a valid university or personal email'),
    country: z.string().min(2, 'Country is required'),
    university: z.string().min(2, 'University or institution name is required'),
    department: z.string().min(2, 'Department or major is required'),
    academic_level: z.string().min(2, 'Academic level is required'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirm_password: z.string(),
    accept_terms: z.boolean().refine((val) => val === true, {
      message: 'You must accept the Terms of Service to proceed',
    }),
  })
  .refine((data) => data.password === data.confirm_password, {
    message: "Passwords don't match",
    path: ['confirm_password'],
  });

type LoginForm = z.infer<typeof loginSchema>;
type RegisterForm = z.infer<typeof registerSchema>;

const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -28 : 28,
    transition: { duration: 0.18, ease: [0.4, 0, 1, 1] as const },
  }),
};

const ACADEMIC_DOMAINS: Array<[string, string]> = [
  ['buet.ac.bd', 'BUET Verified Student'],
  ['du.ac.bd', 'Dhaka University Verified'],
  ['bracu.ac.bd', 'BRAC University Verified'],
  ['northsouth.edu', 'NSU Verified Student'],
  ['nsu.edu', 'NSU Verified Student'],
  ['sust.edu', 'SUST Verified Student'],
  ['iut-dhaka.edu', 'IUT Verified Student'],
  ['aiub.edu', 'AIUB Verified Student'],
];

function detectUniversityDomain(email: string): string | null {
  const lower = email.toLowerCase();
  for (const [domain, label] of ACADEMIC_DOMAINS) {
    if (lower.includes(domain)) return label;
  }
  if (lower.includes('.edu') || lower.includes('.ac.bd')) {
    return 'Recognized Academic Domain';
  }
  return null;
}

function GoogleIcon() {
  return (
    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" />
    </svg>
  );
}

export function AuthPortal({ initialMode = 'signin' }: AuthPortalProps) {
  const brand = useBrandStore((state) => state.brand);
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [direction, setDirection] = useState(initialMode === 'signup' ? 1 : -1);
  const [showSignInPass, setShowSignInPass] = useState(false);
  const [showSignUpPass, setShowSignUpPass] = useState(false);
  const [showConfirmPass, setShowConfirmPass] = useState(false);
  const [serverError, setServerError] = useState('');
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [providers, setProviders] = useState<{ google: boolean; github: boolean }>({ google: false, github: false });

  const [requiresVerification, setRequiresVerification] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [verificationPending, setVerificationPending] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState('');

  const [isResending, setIsResending] = useState(false);
  const [resendMsg, setResendMsg] = useState('');
  const [resendCooldown, setResendCooldown] = useState(0);
  const [legalModal, setLegalModal] = useState<'terms' | 'privacy' | null>(null);

  const { login, user, isAuthenticated, isLoading } = useAuthStore();
  const router = useRouter();

  useEffect(() => {
    if (
      !isLoading &&
      isAuthenticated &&
      user?.role !== 'admin' &&
      user?.role !== 'super_admin' &&
      user?.role !== 'moderator'
    ) {
      router.replace('/dashboard');
    }
  }, [isAuthenticated, isLoading, user, router]);

  useEffect(() => {
    api.auth.providers().then((res) => {
      if (res?.ok && res.providers) setProviders(res.providers);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setTimeout(() => setResendCooldown((prev) => Math.max(0, prev - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  useEffect(() => {
    const onPopState = () => {
      const targetMode: AuthMode = window.location.pathname.includes('/register') ? 'signup' : 'signin';
      setMode((prev) => {
        if (prev !== targetMode) {
          setDirection(targetMode === 'signup' ? 1 : -1);
        }
        return targetMode;
      });
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const switchMode = (nextMode: AuthMode) => {
    if (nextMode === mode) return;
    setDirection(nextMode === 'signup' ? 1 : -1);
    setMode(nextMode);
    setServerError('');
    setRequiresVerification(false);
    setVerificationPending(false);
    setResendMsg('');
    if (typeof window !== 'undefined') {
      const nextUrl = nextMode === 'signup' ? '/register' : '/login';
      if (window.location.pathname !== nextUrl) {
        window.history.replaceState(null, '', nextUrl);
      }
    }
  };

  const loginForm = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { remember: true },
  });

  const registerForm = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      accept_terms: false,
      country: '',
      university: '',
      department: '',
      academic_level: 'Undergraduate',
    },
  });

  const loginEmailVal = loginForm.watch('email') || '';
  const loginDetectedUni = useMemo(() => detectUniversityDomain(loginEmailVal), [loginEmailVal]);

  const firstNameVal = registerForm.watch('first_name') || '';
  const lastNameVal = registerForm.watch('last_name') || '';
  const universityVal = registerForm.watch('university') || '';
  const regEmailVal = registerForm.watch('email') || '';
  const regPasswordVal = registerForm.watch('password') || '';

  const regDetectedUni = useMemo(() => detectUniversityDomain(regEmailVal), [regEmailVal]);

  const passwordScore = useMemo(() => {
    let score = 0;
    if (regPasswordVal.length >= 8) score++;
    if (/[A-Z]/.test(regPasswordVal)) score++;
    if (/[0-9]/.test(regPasswordVal)) score++;
    if (/[^A-Za-z0-9]/.test(regPasswordVal)) score++;
    return score;
  }, [regPasswordVal]);

  const handleOAuth = async (provider: 'google' | 'github') => {
    try {
      setServerError('');
      setIsGoogleLoading(true);
      const res = await api.auth.oauthInitiate(provider);
      if (res.ok && res.url) {
        window.location.href = res.url;
      } else {
        setServerError(res.error || 'Failed to connect to Google Sign-In. Please try again.');
        setIsGoogleLoading(false);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unexpected error during Google Sign-In.';
      setServerError(msg);
      setIsGoogleLoading(false);
    }
  };

  const handleResend = async (targetEmail: string) => {
    if (resendCooldown > 0 || isResending || !targetEmail) return;
    try {
      setIsResending(true);
      setResendMsg('');
      const res = await api.auth.resendVerification(targetEmail);
      setIsResending(false);
      setResendMsg(res.message || 'Verification link resent. Please check your inbox.');
      setResendCooldown(60);
    } catch {
      setIsResending(false);
      setResendMsg('Failed to resend. Please try again shortly.');
    }
  };

  const onSignInSubmit = async (data: LoginForm) => {
    setServerError('');
    setRequiresVerification(false);
    setResendMsg('');
    const deviceMeta = await getExactDeviceDetails();
    const res = await api.auth.login(data.email, data.password, deviceMeta, data.remember !== false);
    if (!res.ok || res.error) {
      if (res.requiresVerification || (res.error && res.error.toLowerCase().includes('verify your email'))) {
        setRequiresVerification(true);
        setUnverifiedEmail(res.email || data.email);
        setServerError('Please verify your email address to access your workspace.');
        return;
      }
      setServerError(res.error ?? 'Invalid email or password');
      return;
    }

    if (res.user && (res.user.role === 'admin' || res.user.role === 'super_admin' || res.user.role === 'moderator')) {
      setServerError('Access restricted: Administrator accounts cannot sign in through the student portal. Please use your designated Administrator URL.');
      return;
    }

    login(res.user, res.accessToken, res.refreshToken);
    router.push('/dashboard');
  };

  const onSignUpSubmit = async (data: RegisterForm) => {
    setServerError('');
    try {
      const res = await api.auth.register({
        first_name: data.first_name,
        last_name: data.last_name,
        email: data.email,
        country: data.country,
        university: data.university,
        department: data.department,
        academicLevel: data.academic_level,
        password: data.password,
        termsAccepted: true,
      });

      if (res.error) {
        setServerError(res.error);
        return;
      }

      setRegisteredEmail(data.email);
      setVerificationPending(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create student account.';
      setServerError(msg);
    }
  };

  return (
    <div className="min-h-dvh lg:h-dvh lg:overflow-hidden w-full bg-background text-foreground flex flex-col justify-between selection:bg-primary/20">
      <header className="w-full px-4 sm:px-8 py-2 border-b border-border bg-card/80 backdrop-blur-md flex items-center justify-between shrink-0">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-muted-foreground hover:text-foreground hover:bg-muted px-3 py-1 rounded-xl transition-all group"
        >
          <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
          <span>Back to Home</span>
        </Link>

        <BrandLogo variant="full" size="sm" linkTo="/" />
      </header>

      <main className="flex-1 min-h-0 flex w-full max-w-6xl mx-auto items-center justify-center px-4 sm:px-6 py-2">
        {verificationPending && mode === 'signup' ? (
          <RegisterVerificationPending
            registeredEmail={registeredEmail}
            isResending={isResending}
            resendCooldown={resendCooldown}
            resendMsg={resendMsg}
            onContinueToLogin={() => switchMode('signin')}
            onResend={() => handleResend(registeredEmail)}
          />
        ) : (
          <div className="w-full grid lg:grid-cols-12 gap-5 lg:gap-7 items-stretch bg-card border border-border rounded-3xl p-4 sm:p-5 shadow-2xl backdrop-blur-2xl lg:h-full lg:max-h-[540px] overflow-hidden">
            {/* Left Brand Panel (Desktop) â€” slides smoothly in place without height jump or clipping */}
            <div className="hidden lg:block lg:col-span-5 h-full overflow-hidden">
              <AnimatePresence mode="wait" custom={direction} initial={false}>
                {mode === 'signin' ? (
                  <motion.div
                    key="signin-brand"
                    custom={direction}
                    variants={SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="h-full flex flex-col justify-between p-4 xl:p-5 rounded-2xl bg-gradient-to-br from-primary/10 via-card to-background border border-primary/20 relative overflow-hidden"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <BrandLogo variant="mark" size="md" />
                      </div>

                      <h2 className="text-lg xl:text-2xl font-extrabold text-foreground tracking-tight leading-snug">
                        Welcome back to your workspace.
                      </h2>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        Collaborate with your squad, join LiveKit video rooms, and scaffold your capstone with HiveMind AI.
                      </p>

                      <div className="space-y-1.5 mt-3">
                        {[
                          { icon: Users, title: 'Smart Squad Matchmaking', desc: 'Find teammates across verified universities' },
                          { icon: Video, title: 'LiveKit Audio & Video Calls', desc: 'Low-latency screen sharing and audio' },
                          { icon: Sparkles, title: 'HiveMind AI Copilot', desc: 'Groq & Gemini Flash sprint assistance' },
                          { icon: ShieldCheck, title: 'Zero-Trust Security', desc: 'PostgreSQL Row-Level Security isolation' },
                        ].map((item, idx) => (
                          <div key={idx} className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-muted/40 border border-border/80">
                            <div className="p-1.5 rounded-lg bg-primary/15 text-primary shrink-0">
                              <item.icon className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-foreground leading-tight">{item.title}</div>
                              <div className="text-[11px] text-muted-foreground leading-tight truncate">{item.desc}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border text-xs text-muted-foreground flex items-center justify-between">
                      <span>Verified student network</span>
                      <span className="text-primary font-semibold">{brand.name}</span>
                    </div>
                  </motion.div>
                ) : (
                  <motion.div
                    key="signup-brand"
                    custom={direction}
                    variants={SLIDE_VARIANTS}
                    initial="enter"
                    animate="center"
                    exit="exit"
                    className="h-full"
                  >
                    <RegisterBrandPanel
                      firstName={firstNameVal}
                      lastName={lastNameVal}
                      university={universityVal}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Right Form Container â€” wider width & constant viewport-fit height */}
            <div className="lg:col-span-7 flex flex-col min-h-0 h-full px-1 sm:px-4 max-w-xl mx-auto w-full">
              {/* Top Sliding Mode Pill Switcher */}
              <div className="flex items-center justify-between gap-3 mb-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Authentication mode"
                  className="relative grid grid-cols-2 w-full max-w-[260px] p-1 rounded-xl bg-muted/60 border border-border"
                >
                  {(['signin', 'signup'] as const).map((tab) => {
                    const active = mode === tab;
                    return (
                      <button
                        key={tab}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => switchMode(tab)}
                        className={`relative z-10 py-1 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                          active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        {active && (
                          <motion.span
                            layoutId="auth-mode-pill"
                            transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                            className="absolute inset-0 rounded-lg bg-primary shadow-sm -z-10"
                          />
                        )}
                        {tab === 'signin' ? 'Sign In' : 'Sign Up'}
                      </button>
                    );
                  })}
                </div>
                <span className="hidden sm:inline text-[11px] font-medium text-muted-foreground">
                  {mode === 'signin' ? 'Student Portal' : 'Free Student Tier'}
                </span>
              </div>

              {/* Sliding Form Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden pr-1 flex flex-col justify-center">
                <AnimatePresence mode="wait" custom={direction} initial={false}>
                  {mode === 'signin' ? (
                    <motion.div
                      key="signin-form"
                      custom={direction}
                      variants={SLIDE_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="w-full"
                    >
                      <div className="mb-2.5">
                        <h1 className="text-xl sm:text-2xl font-extrabold text-foreground tracking-tight">Student Sign In</h1>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                          Enter your university or personal email to access your squads and projects.
                        </p>
                      </div>

                      {(providers.google || providers.github) && (
                        <>
                          <div className="flex flex-col sm:flex-row gap-2 mb-2.5">
                            {providers.google && (
                              <button
                                type="button"
                                onClick={() => handleOAuth('google')}
                                disabled={isGoogleLoading}
                                className="flex-1 h-9 rounded-xl bg-muted/60 hover:bg-muted text-foreground border border-border font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60"
                              >
                                <GoogleIcon />
                                <span>Google</span>
                              </button>
                            )}
                            {providers.github && (
                              <button
                                type="button"
                                onClick={() => handleOAuth('github')}
                                disabled={isGoogleLoading}
                                className="flex-1 h-9 rounded-xl bg-muted/60 hover:bg-muted text-foreground border border-border font-bold text-xs flex items-center justify-center gap-2 transition-all shadow-xs cursor-pointer disabled:opacity-60"
                              >
                                <span>GitHub</span>
                              </button>
                            )}
                          </div>

                          <div className="relative flex items-center justify-center mb-2.5">
                            <div className="w-full border-t border-border" />
                            <span className="absolute px-3 bg-card text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                              or sign in with email
                            </span>
                          </div>
                        </>
                      )}

                      {serverError && (
                        <div className="mb-3 p-3 rounded-xl bg-destructive/10 border border-destructive/30 flex items-start gap-2 text-xs text-destructive">
                          <AlertCircle className="w-4 h-4 shrink-0 text-destructive mt-0.5" />
                          <span className="leading-relaxed">{serverError}</span>
                        </div>
                      )}

                      {requiresVerification && (
                        <div className="mb-3 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                          <p className="text-xs text-amber-500 dark:text-amber-200">
                            Verification email sent to <strong className="text-foreground">{unverifiedEmail}</strong>.
                          </p>
                          <button
                            type="button"
                            onClick={() => handleResend(unverifiedEmail)}
                            disabled={isResending || resendCooldown > 0}
                            className="px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold text-xs hover:bg-primary/90 transition-colors cursor-pointer disabled:opacity-50"
                          >
                            {isResending ? 'Sending...' : resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Verification Email'}
                          </button>
                          {resendMsg && <p className="text-[11px] text-amber-500 dark:text-amber-300 mt-1">{resendMsg}</p>}
                        </div>
                      )}

                      <form onSubmit={loginForm.handleSubmit(onSignInSubmit)} className="space-y-3">
                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-foreground">Email Address</label>
                            {loginDetectedUni && (
                              <span className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded-full flex items-center gap-1">
                                <GraduationCap className="w-3 h-3" />
                                {loginDetectedUni}
                              </span>
                            )}
                          </div>
                          <div className="relative">
                            <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <input
                              type="email"
                              placeholder="student@university.ac.bd"
                              {...loginForm.register('email')}
                              className={`w-full h-9 pl-10 pr-4 bg-muted/40 border ${
                                loginForm.formState.errors.email ? 'border-destructive' : 'border-input focus:border-primary'
                              } rounded-xl text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-sans`}
                            />
                          </div>
                          {loginForm.formState.errors.email && (
                            <p className="mt-0.5 text-xs text-destructive">{loginForm.formState.errors.email.message}</p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-xs font-semibold text-foreground">Password</label>
                            <Link
                              href="/forgot-password"
                              className="text-xs text-primary hover:text-primary/80 transition-colors"
                            >
                              Forgot password?
                            </Link>
                          </div>
                          <div className="relative">
                            <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
                            <input
                              type={showSignInPass ? 'text' : 'password'}
                              placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                              {...loginForm.register('password')}
                              className={`w-full h-9 pl-10 pr-10 bg-muted/40 border ${
                                loginForm.formState.errors.password ? 'border-destructive' : 'border-input focus:border-primary'
                              } rounded-xl text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-sans`}
                            />
                            <button
                              type="button"
                              onClick={() => setShowSignInPass((prev) => !prev)}
                              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5 cursor-pointer"
                              tabIndex={-1}
                            >
                              {showSignInPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          </div>
                          {loginForm.formState.errors.password && (
                            <p className="mt-0.5 text-xs text-destructive">{loginForm.formState.errors.password.message}</p>
                          )}
                        </div>

                        <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer select-none">
                          <input type="checkbox" {...loginForm.register('remember')} className="rounded border-input text-primary focus:ring-primary/20" />
                          <span>Remember me on this device</span>
                        </label>

                        <button
                          type="submit"
                          disabled={loginForm.formState.isSubmitting}
                          className="w-full h-9.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer glow-primary"
                        >
                          {loginForm.formState.isSubmitting ? (
                            <>
                              <span className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                              <span>Signing in...</span>
                            </>
                          ) : (
                            <>
                              <span>Sign In</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </form>
                    </motion.div>
                  ) : (
                    <motion.div
                      key="signup-form"
                      custom={direction}
                      variants={SLIDE_VARIANTS}
                      initial="enter"
                      animate="center"
                      exit="exit"
                      className="w-full"
                    >
                      <div className="mb-2">
                        <h1 className="text-xl font-extrabold text-foreground tracking-tight">Create Your Account</h1>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                          Join {brand.name} to find your squad, build your capstone, and ship your future.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOAuth('google')}
                        disabled={isGoogleLoading}
                        className="w-full h-8.5 rounded-xl bg-muted/60 hover:bg-muted text-foreground border border-border font-bold text-xs flex items-center justify-center gap-2.5 transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] shadow-xs mb-2 cursor-pointer disabled:opacity-60"
                      >
                        {isGoogleLoading ? (
                          <span className="w-4 h-4 border-2 border-foreground border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <GoogleIcon />
                        )}
                        <span>Sign up with Google Workspace</span>
                      </button>

                      <div className="relative flex items-center justify-center mb-2">
                        <div className="w-full border-t border-border" />
                        <span className="absolute px-3 bg-card text-[10px] font-medium text-muted-foreground uppercase tracking-wider">
                          or register with email
                        </span>
                      </div>

                      {serverError && (
                        <div className="mb-2 p-2 rounded-xl bg-destructive/10 border border-destructive/30 flex items-start gap-2 text-xs text-destructive">
                          <AlertCircle className="w-4 h-4 shrink-0 text-destructive mt-0.5" />
                          <span className="leading-relaxed">{serverError}</span>
                        </div>
                      )}

                      <form onSubmit={registerForm.handleSubmit(onSignUpSubmit)} className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-foreground mb-1">First Name</label>
                            <div className="relative">
                              <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                              <input
                                type="text"
                                placeholder="Rahim"
                                {...registerForm.register('first_name')}
                                className={`w-full h-8.5 pl-9 pr-3 bg-muted/40 border ${
                                  registerForm.formState.errors.first_name ? 'border-destructive' : 'border-input focus:border-primary'
                                } rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all`}
                              />
                            </div>
                            {registerForm.formState.errors.first_name && (
                              <p className="mt-0.5 text-[11px] text-destructive">{registerForm.formState.errors.first_name.message}</p>
                            )}
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-foreground mb-1">Last Name</label>
                            <input
                              type="text"
                              placeholder="Chowdhury"
                              {...registerForm.register('last_name')}
                              className={`w-full h-8.5 px-3 bg-muted/40 border ${
                                registerForm.formState.errors.last_name ? 'border-destructive' : 'border-input focus:border-primary'
                              } rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all`}
                            />
                            {registerForm.formState.errors.last_name && (
                              <p className="mt-0.5 text-[11px] text-destructive">{registerForm.formState.errors.last_name.message}</p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <UniversityPicker
                            value={universityVal}
                            error={registerForm.formState.errors.university?.message}
                            onSelect={(uni) => registerForm.setValue('university', uni, { shouldValidate: true })}
                          />

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-semibold text-foreground">Student Email</label>
                              {regDetectedUni && (
                                <span className="text-[10px] font-semibold text-emerald-500 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded-full flex items-center gap-1 truncate max-w-[130px]">
                                  <GraduationCap className="w-2.5 h-2.5 shrink-0" />
                                  <span className="truncate">{regDetectedUni}</span>
                                </span>
                              )}
                            </div>
                            <div className="relative">
                              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                              <input
                                type="email"
                                placeholder="student@university.ac.bd"
                                {...registerForm.register('email')}
                                className={`w-full h-8.5 pl-9 pr-3 bg-muted/40 border ${
                                  registerForm.formState.errors.email ? 'border-destructive' : 'border-input focus:border-primary'
                                } rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all`}
                              />
                            </div>
                            {registerForm.formState.errors.email && (
                              <p className="mt-0.5 text-[11px] text-destructive">{registerForm.formState.errors.email.message}</p>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-foreground mb-1">Password</label>
                            <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                              <input
                                type={showSignUpPass ? 'text' : 'password'}
                                placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                                {...registerForm.register('password')}
                                className={`w-full h-8.5 pl-9 pr-8 bg-muted/40 border ${
                                  registerForm.formState.errors.password ? 'border-destructive' : 'border-input focus:border-primary'
                                } rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowSignUpPass((prev) => !prev)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                tabIndex={-1}
                              >
                                {showSignUpPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold text-foreground mb-1">Confirm Password</label>
                            <div className="relative">
                              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                              <input
                                type={showConfirmPass ? 'text' : 'password'}
                                placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
                                {...registerForm.register('confirm_password')}
                                className={`w-full h-8.5 pl-9 pr-8 bg-muted/40 border ${
                                  registerForm.formState.errors.confirm_password ? 'border-destructive' : 'border-input focus:border-primary'
                                } rounded-xl text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowConfirmPass((prev) => !prev)}
                                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                                tabIndex={-1}
                              >
                                {showConfirmPass ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>
                        </div>

                        {(registerForm.formState.errors.password || registerForm.formState.errors.confirm_password) && (
                          <p className="text-[11px] text-destructive">
                            {registerForm.formState.errors.password?.message || registerForm.formState.errors.confirm_password?.message}
                          </p>
                        )}

                        {regPasswordVal && (
                          <div className="space-y-1">
                            <div className="flex gap-1 h-1">
                              {[1, 2, 3, 4].map((step) => (
                                <div
                                  key={step}
                                  className={`flex-1 rounded-full transition-all duration-300 ${
                                    passwordScore >= step
                                      ? passwordScore <= 2
                                        ? 'bg-destructive'
                                        : passwordScore === 3
                                          ? 'bg-amber-500'
                                          : 'bg-emerald-500'
                                      : 'bg-muted'
                                  }`}
                                />
                              ))}
                            </div>
                            <div className="flex justify-between text-[10px] text-muted-foreground font-mono">
                              <span>Strength</span>
                              <span
                                className={
                                  passwordScore === 4
                                    ? 'text-emerald-500 dark:text-emerald-400 font-bold'
                                    : passwordScore >= 2
                                      ? 'text-amber-500 dark:text-amber-400'
                                      : 'text-destructive'
                                }
                              >
                                {passwordScore === 4 ? 'Strong' : passwordScore >= 2 ? 'Medium' : 'Weak'}
                              </span>
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              {...registerForm.register('accept_terms')}
                              className="mt-0.5 rounded bg-muted/40 border-input text-primary focus:ring-primary/20"
                            />
                            <span className="text-[11px] text-muted-foreground leading-normal">
                              I agree to the{' '}
                              <button
                                type="button"
                                onClick={() => setLegalModal('terms')}
                                className="text-primary hover:underline underline-offset-2 cursor-pointer"
                              >
                                Terms of Service
                              </button>{' '}
                              and{' '}
                              <button
                                type="button"
                                onClick={() => setLegalModal('privacy')}
                                className="text-primary hover:underline underline-offset-2 cursor-pointer"
                              >
                                Privacy Policy
                              </button>
                              .
                            </span>
                          </label>
                          {registerForm.formState.errors.accept_terms && (
                            <p className="mt-0.5 text-[11px] text-destructive">{registerForm.formState.errors.accept_terms.message}</p>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={registerForm.formState.isSubmitting}
                          className="w-full h-9.5 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs sm:text-sm transition-all duration-200 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2 shadow-lg shadow-primary/20 cursor-pointer glow-primary"
                        >
                          {registerForm.formState.isSubmitting ? (
                            <>
                              <span className="w-4 h-4 border-2 border-primary-foreground border-t-transparent rounded-full animate-spin" />
                              <span>Creating Account...</span>
                            </>
                          ) : (
                            <>
                              <span>Create Student Account</span>
                              <ArrowRight className="w-4 h-4" />
                            </>
                          )}
                        </button>
                      </form>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
      </main>

      {legalModal && (
        <LegalModal isOpen={true} type={legalModal} onClose={() => setLegalModal(null)} />
      )}

      <footer className="w-full py-2 text-center text-xs text-muted-foreground border-t border-border flex items-center justify-center gap-2 shrink-0">
        <a
          href={brand.organization.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 hover:opacity-80 transition-opacity"
          title={`${brand.organization.name} â€” ${brand.organization.tagline}`}
        >
          <BrandLogo variant="org" size="xs" />
        </a>
        <span>
          &copy; {new Date().getFullYear()} {brand.name}. A flagship product of{' '}
          <a
            href={brand.organization.url}
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-foreground hover:text-primary transition-colors"
          >
            {brand.organization.name}
          </a>
          .
        </span>
      </footer>
    </div>
  );
}
