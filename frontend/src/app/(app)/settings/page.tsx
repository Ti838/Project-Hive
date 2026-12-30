'use client';

import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Settings, Shield, Bell, Moon, Globe, Languages, User as UserIcon,
  Link2, CheckCircle2, Laptop,
} from 'lucide-react';
import { useAuthStore, useUIStore } from '@/lib/store';
import { useTheme } from '@/context/ThemeContext';
import { api } from '@/lib/api';
import { HiveAIIcon } from '@/components/ai/HiveAIIcon';
import { cn } from '@/lib/utils';
import { NotificationSoundSettings } from '@/components/settings/NotificationSoundSettings';
import { UserSecurityCenter } from '@/components/settings/UserSecurityCenter';
import { BRAND_CONFIG } from '@/lib/brandConfig';
import { SettingsProfileTab } from '@/features/settings/components/SettingsProfileTab';
import { SettingsPrivacyTab } from '@/features/settings/components/SettingsPrivacyTab';
import { SettingsSessionsTab } from '@/features/settings/components/SettingsSessionsTab';
import {
  SettingsAiTab,
  SettingsAppearanceTab,
  SettingsConnectedTab,
  SettingsTranslationTab,
} from '@/features/settings/components/SettingsPreferencesTabs';

type SettingsTab = 'profile' | 'privacy' | 'security' | 'sessions' | 'ai' | 'translation' | 'notifications' | 'appearance' | 'connected';

export default function SettingsPage() {
  const { user, updateUser } = useAuthStore();
  const {
    hiveAiEnabled,
    setHiveAiEnabled,
    soundEnabled,
    setSoundEnabled,
    soundVolume,
    setSoundVolume,
    soundPack,
    setSoundPack,
  } = useUIStore();
  const { theme, resolvedTheme, setTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  const [firstName, setFirstName] = useState(user?.first_name || user?.firstName || '');
  const [lastName, setLastName] = useState(user?.last_name || user?.lastName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [university, setUniversity] = useState(user?.university || '');
  const [major, setMajor] = useState(user?.major || user?.department || '');
  const [yearOfStudy, setYearOfStudy] = useState(user?.year_of_study || user?.yearOfStudy || 1);
  const [hoursPerWeek, setHoursPerWeek] = useState(user?.hours_per_week || user?.hoursPerWeek || 10);
  const [githubUrl, setGithubUrl] = useState(user?.github || user?.github_url || '');
  const [linkedinUrl, setLinkedinUrl] = useState(user?.linkedin || user?.linkedin_url || '');
  const [portfolioUrl, setPortfolioUrl] = useState(user?.portfolio || user?.portfolio_url || '');
  const [isPublic, setIsPublic] = useState(user?.is_public ?? true);
  const [lookingForSquads, setLookingForSquads] = useState(true);

  const [emailNotifications, setEmailNotifications] = useState(true);
  const [directMessageAlerts, setDirectMessageAlerts] = useState(true);
  const [mentionPings, setMentionPings] = useState(true);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [sessions, setSessions] = useState<any[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [locationPrivacy, setLocationPrivacy] = useState<'private' | 'campus' | 'city'>('campus');

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [exporting, setExporting] = useState(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  useEffect(() => {
    if (user) {
      setFirstName(user.first_name || user.firstName || '');
      setLastName(user.last_name || user.lastName || '');
      setBio(user.bio || '');
      setUniversity(user.university || '');
      setMajor(user.major || user.department || '');
      setYearOfStudy(user.year_of_study || user.yearOfStudy || 1);
      setHoursPerWeek(user.hours_per_week || user.hoursPerWeek || 10);
      setGithubUrl(user.github || user.github_url || '');
      setLinkedinUrl(user.linkedin || user.linkedin_url || '');
      setPortfolioUrl(user.portfolio || user.portfolio_url || '');
      setIsPublic(user.is_public ?? true);

      const userSettings = user.settings || {};
      if (userSettings.emailNotifications !== undefined) setEmailNotifications(Boolean(userSettings.emailNotifications));
      if (userSettings.directMessageAlerts !== undefined) setDirectMessageAlerts(Boolean(userSettings.directMessageAlerts));
      if (userSettings.mentionPings !== undefined) setMentionPings(Boolean(userSettings.mentionPings));
      if (userSettings.lookingForSquads !== undefined) setLookingForSquads(Boolean(userSettings.lookingForSquads));
      if (userSettings.locationPrivacy) setLocationPrivacy(userSettings.locationPrivacy);
    }
  }, [user]);

  const fetchSessions = async () => {
    try {
      setLoadingSessions(true);
      const res = await api.users.getSessions();
      if (res && res.sessions) {
        setSessions(res.sessions);
      }
    } catch (err) {
      console.warn('Could not load user sessions:', err);
    } finally {
      setLoadingSessions(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'sessions' || activeTab === 'security') {
      fetchSessions();
    }
  }, [activeTab]);

  const handleDeleteAccount = async (password: string): Promise<string | null> => {
    if (!user?.id) return 'No active account.';
    try {
      const res = await api.users.deleteOwnAccount(user.id, password);
      if (res.ok) {
        showToast('Account permanently deleted');
        setTimeout(() => {
          window.location.href = '/login';
        }, 1200);
        return null;
      }
      return res.error || 'Could not delete account.';
    } catch {
      return 'Failed to delete account. Please try again.';
    }
  };

  const handleUpdateSetting = async (key: string, value: any) => {
    if (key === 'emailNotifications') setEmailNotifications(value);
    if (key === 'directMessageAlerts') setDirectMessageAlerts(value);
    if (key === 'mentionPings') setMentionPings(value);
    if (key === 'lookingForSquads') setLookingForSquads(value);
    if (key === 'theme') {
      setTheme(value);
    }

    try {
      const res = await api.users.updateSettings({ [key]: value });
      if (res.ok && res.user) {
        updateUser(res.user);
        showToast('Settings saved to your cloud profile');
      } else {
        const currentSettings = user?.settings || {};
        const fallbackRes = await api.users.update({
          settings: { ...currentSettings, [key]: value },
        } as any);
        if (fallbackRes.ok && fallbackRes.user) {
          updateUser(fallbackRes.user);
          showToast('Settings saved to your cloud profile');
        }
      }
    } catch (err: any) {
      console.warn('Failed to sync setting to server:', err);
      showToast('Preference updated');
    }
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    setSaved(false);

    try {
      const res = await api.users.update({
        first_name: firstName,
        last_name: lastName,
        bio,
        university,
        major,
        year_of_study: Number(yearOfStudy),
        hours_per_week: Number(hoursPerWeek),
        github: githubUrl,
        linkedin: linkedinUrl,
        portfolio: portfolioUrl,
        is_public: isPublic,
      });

      if (res.ok && res.user) {
        updateUser(res.user);
        setSaved(true);
        showToast('Profile updated successfully');
        setTimeout(() => setSaved(false), 3000);
      } else {
        showToast(res.error || 'Failed to update profile');
      }
    } catch {
      showToast('An error occurred while saving profile');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await api.users.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      showToast('Device session revoked');
    } catch {
      showToast('Failed to revoke session');
    }
  };

  const handleRevokeOtherSessions = async () => {
    try {
      await api.users.revokeOtherSessions();
      setSessions((prev) => prev.filter((s) => s.is_current || s.isCurrent));
      showToast('Logged out of all other active sessions');
    } catch {
      showToast('Failed to revoke other sessions');
    }
  };

  const handleExportData = async () => {
    setExporting(true);
    try {
      const [userRes, projectsRes] = await Promise.allSettled([
        api.users.me(),
        api.projects.list({}),
      ]);

      const myProjects = projectsRes.status === 'fulfilled' && projectsRes.value.ok
        ? (projectsRes.value.projects || []).filter((p) => p.owner_id === user?.id || p.creator_id === user?.id)
        : [];

      const exportBundle = {
        exportedAt: new Date().toISOString(),
        platform: `${BRAND_CONFIG.name} Collaboration Engine`,
        version: BRAND_CONFIG.version,
        user: userRes.status === 'fulfilled' && userRes.value.ok ? userRes.value : user,
        authoredProjects: myProjects,
        settings: user?.settings || {},
      };

      const blob = new Blob([JSON.stringify(exportBundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${BRAND_CONFIG.shortName.toLowerCase()}-data-${user?.id || 'export'}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Data exported successfully (JSON)');
    } catch (err) {
      console.error('Export failed:', err);
      showToast('Failed to export data');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
          <Settings className="w-5 h-5" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings & Security</h1>
          <p className="text-sm text-muted-foreground">Manage your identity, sessions, privacy, Hive AI, and notifications</p>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border/60 scrollbar-none">
        {[
          { id: 'profile', label: 'Profile & Info', icon: UserIcon },
          { id: 'privacy', label: 'Privacy & Social', icon: Globe },
          { id: 'security', label: 'Password & Auth', icon: Shield },
          { id: 'sessions', label: 'Active Devices', icon: Laptop },
          { id: 'ai', label: 'Hive AI', isAi: true },
          { id: 'translation', label: 'Translation', icon: Languages },
          { id: 'notifications', label: 'Notifications', icon: Bell },
          { id: 'appearance', label: 'Appearance', icon: Moon },
          { id: 'connected', label: 'Integrations', icon: Link2 },
        ].map((tab) => {
          const active = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as SettingsTab)}
              className={cn(
                'flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer',
                active
                  ? 'bg-primary text-primary-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
              )}
            >
              {tab.isAi ? (
                <HiveAIIcon size={14} className={active ? 'text-primary-foreground' : 'text-amber-500'} />
              ) : Icon ? (
                <Icon className="w-3.5 h-3.5 shrink-0" />
              ) : null}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'profile' && (
        <SettingsProfileTab
          firstName={firstName}
          setFirstName={setFirstName}
          lastName={lastName}
          setLastName={setLastName}
          bio={bio}
          setBio={setBio}
          university={university}
          setUniversity={setUniversity}
          major={major}
          setMajor={setMajor}
          githubUrl={githubUrl}
          setGithubUrl={setGithubUrl}
          linkedinUrl={linkedinUrl}
          setLinkedinUrl={setLinkedinUrl}
          portfolioUrl={portfolioUrl}
          setPortfolioUrl={setPortfolioUrl}
          saving={saving}
          saved={saved}
          onSave={handleSaveProfile}
        />
      )}

      {activeTab === 'privacy' && (
        <SettingsPrivacyTab
          isPublic={isPublic}
          onTogglePublic={(checked) => {
            setIsPublic(checked);
            api.users.update({ is_public: checked } as any);
            showToast('Profile visibility updated');
          }}
          lookingForSquads={lookingForSquads}
          onToggleLookingForSquads={(checked) => handleUpdateSetting('lookingForSquads', checked)}
          locationPrivacy={locationPrivacy}
          onChangeLocationPrivacy={(val) => {
            setLocationPrivacy(val);
            handleUpdateSetting('locationPrivacy', val);
          }}
          exporting={exporting}
          onExportData={handleExportData}
        />
      )}

      {activeTab === 'security' && (
        <UserSecurityCenter
          user={user}
          sessions={sessions}
          loadingSessions={loadingSessions}
          onRefreshSessions={fetchSessions}
          onRevokeSession={handleRevokeSession}
          onRevokeOtherSessions={handleRevokeOtherSessions}
          onExportData={handleExportData}
          exporting={exporting}
          onDeleteAccount={handleDeleteAccount}
        />
      )}

      {activeTab === 'sessions' && (
        <SettingsSessionsTab
          sessions={sessions}
          loadingSessions={loadingSessions}
          onRevokeSession={handleRevokeSession}
          onRevokeOtherSessions={handleRevokeOtherSessions}
        />
      )}

      {activeTab === 'ai' && (
        <SettingsAiTab hiveAiEnabled={hiveAiEnabled} setHiveAiEnabled={setHiveAiEnabled} />
      )}

      {activeTab === 'translation' && (
        <SettingsTranslationTab
          enabled={user?.settings?.translationEnabled === true}
          sourceLanguage={user?.settings?.translationSourceLanguage || 'zh'}
          targetLanguage={user?.settings?.translationTargetLanguage || 'en'}
          onToggle={(enabled) => handleUpdateSetting('translationEnabled', enabled)}
          onSourceLanguageChange={(language) => handleUpdateSetting('translationSourceLanguage', language)}
          onTargetLanguageChange={(language) => handleUpdateSetting('translationTargetLanguage', language)}
        />
      )}

      {activeTab === 'notifications' && (
        <NotificationSoundSettings
          soundEnabled={soundEnabled}
          setSoundEnabled={setSoundEnabled}
          soundPack={soundPack}
          setSoundPack={setSoundPack}
          soundVolume={soundVolume}
          setSoundVolume={setSoundVolume}
          emailNotifications={emailNotifications}
          directMessageAlerts={directMessageAlerts}
          mentionPings={mentionPings}
          handleUpdateSetting={handleUpdateSetting}
        />
      )}

      {activeTab === 'appearance' && (
        <SettingsAppearanceTab
          theme={theme}
          resolvedTheme={resolvedTheme}
          onSelectTheme={(nextTheme) => handleUpdateSetting('theme', nextTheme)}
        />
      )}

      {activeTab === 'connected' && <SettingsConnectedTab githubUrl={githubUrl} />}

      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl surface-floating border border-foreground/10 text-white text-xs font-semibold shadow-2xl"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
