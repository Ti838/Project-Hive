'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Smartphone,
  Laptop,
  Globe,
  KeyRound,
  Download,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { SecurityModals } from '@/features/settings/components/SecurityModals';

interface UserSecurityCenterProps {
  user: any;
  sessions: any[];
  loadingSessions: boolean;
  onRefreshSessions: () => void;
  onRevokeSession: (sessionId: string) => void;
  onRevokeOtherSessions: () => void;
  onExportData: () => void;
  exporting: boolean;
  onDeleteAccount: (password: string) => Promise<string | null> | void;
}

export function UserSecurityCenter({
  user,
  sessions,
  loadingSessions,
  onRefreshSessions,
  onRevokeSession,
  onRevokeOtherSessions,
  onExportData,
  exporting,
  onDeleteAccount,
}: UserSecurityCenterProps) {
  // Password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Email verification resend state
  const [resendingEmail, setResendingEmail] = useState(false);
  const [resendStatus, setResendStatus] = useState<string | null>(null);

  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  // Account deletion dialog
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  // Password Strength Calculation (0 - 100)
  const getPasswordStrength = (pass: string) => {
    if (!pass) return 0;
    let score = 0;
    if (pass.length >= 8) score += 25;
    if (pass.length >= 12) score += 15;
    if (/[A-Z]/.test(pass)) score += 20;
    if (/[a-z]/.test(pass)) score += 10;
    if (/[0-9]/.test(pass)) score += 15;
    if (/[^A-Za-z0-9]/.test(pass)) score += 15;
    return Math.min(100, score);
  };

  const passwordScore = getPasswordStrength(newPassword);
  const getStrengthColor = (score: number) => {
    if (score < 40) return 'bg-rose-500 text-rose-400';
    if (score < 75) return 'bg-amber-500 text-amber-400';
    return 'bg-emerald-500 text-emerald-400';
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }

    if (newPassword.length < 8) {
      setPasswordError('Password must be at least 8 characters long');
      return;
    }

    try {
      setChangingPassword(true);
      const res = await api.users.changePassword(currentPassword, newPassword);
      if (res.ok) {
        setPasswordSuccess(res.message || 'Password changed successfully!');
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
      } else {
        setPasswordError(res.error || 'Failed to update password');
      }
    } catch (err: any) {
      setPasswordError(err.message || 'Error updating password');
    } finally {
      setChangingPassword(false);
    }
  };

  const handleResendEmail = async () => {
    if (!user?.email) return;
    try {
      setResendingEmail(true);
      setResendStatus(null);
      const res = await api.auth.resendVerification(user.email);
      setResendStatus(res.message || 'Verification link sent to your inbox!');
    } catch {
      setResendStatus('Failed to resend verification email.');
    } finally {
      setResendingEmail(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* â”€â”€â”€ 1. Account Protection Header Card â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="bg-card border border-border/70 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-5">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2.5">
              <ShieldCheck className="w-5 h-5 text-amber-500" />
              <span>User Security Center</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Manage zero-trust identity authentication, device hygiene, and account privacy.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <span className="px-3 py-1 rounded-full text-xs font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Zero-Trust Guard Active
            </span>
          </div>
        </div>

        {/* Security Checklist Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Email Verification Status */}
          <div className="p-4 rounded-2xl bg-muted/40 border border-border/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
              <span>Email Verification</span>
              {user?.is_verified || user?.isVerified ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
            </div>
            <div className="font-bold text-sm text-foreground">
              {user?.is_verified || user?.isVerified ? 'Email Confirmed' : 'Verification Required'}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {user?.email || 'No email attached'}
            </p>
            {!(user?.is_verified || user?.isVerified) && (
              <button
                type="button"
                onClick={handleResendEmail}
                disabled={resendingEmail}
                className="mt-2 w-full py-1.5 px-3 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold transition-colors disabled:opacity-50"
              >
                {resendingEmail ? 'Sending...' : 'Resend Verification Link'}
              </button>
            )}
            {resendStatus && (
              <p className="text-[10px] text-amber-400">{resendStatus}</p>
            )}
          </div>

          {/* Password Policy */}
          <div className="p-4 rounded-2xl bg-muted/40 border border-border/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
              <span>Account Protection</span>
              <KeyRound className="w-4 h-4 text-primary" />
            </div>
            <div className="font-bold text-sm text-foreground">
              Password &amp; Session Guard
            </div>
            <p className="text-[11px] text-muted-foreground">
              Rotating hashed refresh tokens and live session checks protect your account.
            </p>
          </div>

          {/* Active Sessions Count */}
          <div className="p-4 rounded-2xl bg-muted/40 border border-border/60 space-y-2">
            <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center justify-between">
              <span>Active Sessions</span>
              <Laptop className="w-4 h-4 text-cyan-400" />
            </div>
            <div className="font-bold text-sm text-foreground">
              {sessions.length} {sessions.length === 1 ? 'Device Connected' : 'Devices Connected'}
            </div>
            <p className="text-[11px] text-muted-foreground">
              Current browser and authorized devices.
            </p>
            {sessions.length > 1 && (
              <button
                type="button"
                onClick={onRevokeOtherSessions}
                className="mt-2 w-full py-1.5 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold transition-colors"
              >
                Revoke Other Sessions
              </button>
            )}
          </div>
        </div>
      </div>

      {/* â”€â”€â”€ 2. Password Hardening & Change â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="bg-card border border-border/70 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border/50 pb-4">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-primary" />
            <h3 className="text-base font-semibold text-foreground">Change Password</h3>
          </div>
          <span className="text-[11px] text-muted-foreground font-mono">Bcrypt 12 Rounds Salted</span>
        </div>

        <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Current Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢â€¢"
              className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">New Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none transition-colors"
            />

            {/* Password Strength Meter */}
            {newPassword.length > 0 && (
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">Password Strength</span>
                  <span className={cn('font-semibold', getStrengthColor(passwordScore).split(' ')[1])}>
                    {passwordScore < 40 ? 'Weak' : passwordScore < 75 ? 'Good' : 'Strong'} ({passwordScore}%)
                  </span>
                </div>
                <div className="w-full h-1.5 bg-muted rounded-full overflow-hidden">
                  <div
                    className={cn('h-full transition-all duration-300', getStrengthColor(passwordScore).split(' ')[0])}
                    style={{ width: `${passwordScore}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-muted-foreground">Confirm New Password</label>
            <input
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-type new password"
              className="w-full h-10 px-3.5 bg-muted/50 rounded-xl text-sm border border-transparent focus:border-primary focus:outline-none transition-colors"
            />
          </div>

          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1.5 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showPassword ? 'Hide passwords' : 'Show passwords'}</span>
          </button>

          {passwordError && (
            <p className="text-xs text-rose-400 flex items-center gap-1.5 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/20">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {passwordError}
            </p>
          )}

          {passwordSuccess && (
            <p className="text-xs text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20">
              <CheckCircle2 className="w-4 h-4 shrink-0" /> {passwordSuccess}
            </p>
          )}

          <button
            type="submit"
            disabled={changingPassword}
            className="px-6 py-2.5 bg-primary text-primary-foreground font-semibold rounded-xl text-sm hover:bg-primary/90 tap-press transition-all shadow-xs disabled:opacity-50 cursor-pointer"
          >
            {changingPassword ? 'Updating Password...' : 'Save New Password'}
          </button>
        </form>
      </div>

      {/* â”€â”€â”€ 3. Active Devices & Sessions â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="bg-card border border-border/70 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-4">
          <div>
            <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
              <Laptop className="w-4 h-4 text-primary" /> Active Login Sessions
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              Live devices with cryptographic JWT tokens authenticated to your account
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRefreshSessions}
              className="p-2 rounded-xl bg-muted/60 hover:bg-muted text-muted-foreground hover:text-foreground text-xs transition-colors"
              title="Refresh sessions"
            >
              <RefreshCw className={cn('w-4 h-4', loadingSessions && 'animate-spin')} />
            </button>

            {sessions.length > 1 && (
              <button
                type="button"
                onClick={onRevokeOtherSessions}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold rounded-xl transition-all"
              >
                <LogOut className="w-3.5 h-3.5" /> Revoke Other Sessions
              </button>
            )}
          </div>
        </div>

        <div className="space-y-3">
          {sessions.map((sess, idx) => (
            <div
              key={sess.id || idx}
              className={cn(
                'p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3',
                sess.is_current
                  ? 'bg-primary/5 border-primary/30 shadow-xs'
                  : 'bg-muted/30 border-border/60 hover:bg-muted/50'
              )}
            >
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-muted/70 flex items-center justify-center shrink-0">
                  {sess.device_category === 'mobile' ? (
                    <Smartphone className="w-5 h-5 text-amber-400" />
                  ) : (
                    <Laptop className="w-5 h-5 text-primary" />
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-sm text-foreground">
                      {sess.browser_name || 'Chrome'} on {sess.os_name || 'Windows'}
                    </span>
                    {sess.is_current && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/20 text-primary border border-primary/30">
                        This Device
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground font-mono">
                    <span>IP: {sess.ip_address}</span>
                    <span>â€¢</span>
                    <span>{sess.city || 'Campus'}, {sess.country || 'BD'}</span>
                    <span>â€¢</span>
                    <span>Active: {new Date(sess.last_active_at || sess.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                </div>
              </div>

              {!sess.is_current && (
                <button
                  type="button"
                  onClick={() => onRevokeSession(sess.id)}
                  className="px-3 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 text-xs font-semibold self-start sm:self-auto transition-colors"
                >
                  Revoke
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* â”€â”€â”€ 4. Data Privacy & Account Deletion â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="bg-card border border-border/70 rounded-3xl p-6 sm:p-8 space-y-6 shadow-xs">
        <h3 className="text-base font-semibold text-foreground flex items-center gap-2 border-b border-border/50 pb-4">
          <Globe className="w-4 h-4 text-primary" /> Data Governance & Account Rights
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Data Portability */}
          <div className="p-4 rounded-2xl bg-muted/30 border border-border/60 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-foreground">
              <Download className="w-4 h-4 text-primary" /> Export My Data (GDPR)
            </div>
            <p className="text-xs text-muted-foreground">
              Download a complete JSON export of your student profile, enrolled squads, projects, and platform interactions.
            </p>
            <button
              type="button"
              onClick={onExportData}
              disabled={exporting}
              className="px-4 py-2 bg-primary/10 hover:bg-primary/20 text-primary font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5 disabled:opacity-50"
            >
              {exporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span>{exporting ? 'Preparing Download...' : 'Download JSON Archive'}</span>
            </button>
          </div>

          {/* Account Deletion */}
          <div className="p-4 rounded-2xl bg-rose-500/5 border border-rose-500/20 space-y-3">
            <div className="flex items-center gap-2 font-bold text-sm text-rose-400">
              <Trash2 className="w-4 h-4" /> Danger Zone: Delete Account
            </div>
            <p className="text-xs text-muted-foreground">
              Permanently delete your profile, team memberships, and active credentials. This action is irreversible.
            </p>
            <button
              type="button"
              onClick={() => setShowDeleteModal(true)}
              className="px-4 py-2 bg-rose-500 hover:bg-rose-600 text-white font-semibold text-xs rounded-xl transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete My Account</span>
            </button>
          </div>
        </div>
      </div>

      <SecurityModals
        showDeleteModal={showDeleteModal}
        setShowDeleteModal={(open) => {
          setShowDeleteModal(open);
          if (!open) {
            setDeleteError(null);
            setDeletePassword('');
            setDeleteConfirmText('');
          }
        }}
        deleteConfirmText={deleteConfirmText}
        setDeleteConfirmText={setDeleteConfirmText}
        deletePassword={deletePassword}
        setDeletePassword={setDeletePassword}
        requiresPassword={(user?.auth_provider || 'local') === 'local'}
        deleteError={deleteError}
        deleting={deleting}
        onConfirmDelete={async () => {
          setDeleteError(null);
          setDeleting(true);
          try {
            const err = await onDeleteAccount(deletePassword);
            if (err) setDeleteError(err);
            else setShowDeleteModal(false);
          } finally {
            setDeleting(false);
          }
        }}
      />
    </div>
  );
}

