'use client';
// ─── ProjectHive Studio Profile Page (Facebook & LinkedIn Grade) ────────────────

import { useEffect, useState, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSearchParams } from 'next/navigation';
import { useForm, type SubmitHandler } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { X, Loader2, Camera, ImagePlus, CheckCircle2 } from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useSocket } from '@/hooks/useSocket';
import { displayName, getAvatarColor } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/UserAvatar';
import type { User, RelationshipState } from '@/types';

// ─── Validation schema ─────────────────────────────────────────────────────────
const profileSchema = z.object({
  first_name:    z.string().min(1, 'First name required'),
  last_name:     z.string().min(1, 'Last name required'),
  bio:           z.string().max(300, 'Bio max 300 chars').optional().or(z.literal('')),
  university:    z.string().optional().or(z.literal('')),
  department:    z.string().optional().or(z.literal('')),
  year_of_study: z.coerce.number().min(1).max(10).optional(),
  github_url:    z.string().url('Invalid URL').optional().or(z.literal('')),
  linkedin_url:  z.string().url('Invalid URL').optional().or(z.literal('')),
  portfolio_url: z.string().url('Invalid URL').optional().or(z.literal('')),
});
type ProfileForm = z.infer<typeof profileSchema>;

// ─── Skill Tag Editor ──────────────────────────────────────────────────────────
import { ProfileSkeleton } from './ProfileHelpers';
import { ProfileEditForm } from './ProfileEditForm';
import {
  ProfileOverviewTab,
  ProfileSkillsTab,
  ProfileProjectsTab,
  ProfileFriendsTab,
} from './ProfileTabs';
import { useProfileRelationships } from './useProfileRelationships';
import { useProfileImageUploads } from './useProfileImageUploads';
import { ProfileRelationshipActions } from './ProfileRelationshipActions';
import { ProfileIdentity } from './ProfileIdentity';
import { ProfileTabNavigation, type ProfileTabId } from './ProfileTabNavigation';
import { ProfileLoadError, ProfileNotFound } from './ProfileStatus';

// ─── Profile Master Component ────────────────────────────────────────────────
export function ProfileView({ paramsId }: { paramsId?: string }) {
  const searchParams = useSearchParams();
  const queryId = searchParams.get('id') || searchParams.get('uid') || paramsId;

  const { user: currentUser, updateUser } = useAuthStore();
  const [profileUser, setProfileUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [editing, setEditing] = useState(false);
  const [skills, setSkills] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Tabs: 'overview' | 'skills' | 'projects' | 'friends'
  const [activeTab, setActiveTab] = useState<ProfileTabId>('overview');

  // Secondary Tab Data
  const [friendsList, setFriendsList] = useState<User[]>([]);
  const [loadingFriends, setLoadingFriends] = useState(false);
  const [projectsList, setProjectsList] = useState<any[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  // Skills endorsements state
  const [endorsedSkills, setEndorsedSkills] = useState<Record<string, number>>({});
  const [userEndorsedSet, setUserEndorsedSet] = useState<Set<string>>(new Set());

  // Image Upload Refs
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const isOwnProfile = !queryId || queryId === currentUser?.id;
  const activeUser = isOwnProfile ? currentUser : profileUser;

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };
  const {
    uploadingAvatar,
    uploadingBanner,
    uploadError,
    setUploadError,
    handleAvatarFileChange,
    handleBannerFileChange,
  } = useProfileImageUploads({ setProfileUser, showToast });
  const {
    relState,
    setRelState,
    isHoveringSent,
    setIsHoveringSent,
    showFriendMenu,
    setShowFriendMenu,
    actionLoading,
    handleSendFriendRequest,
    handleCancelRequest,
    handleAcceptRequest,
    handleRejectRequest,
    handleUnfriend,
    handleUnblock,
  } = useProfileRelationships({ profileUser, setProfileUser, showToast });

  // ─── Real-time Socket Event Listener ─────────────────────────────────────────
  useSocket({
    onRelationshipUpdate: (data) => {
      if (!activeUser || !currentUser) return;
      if (data.senderId === activeUser.id || data.receiverId === activeUser.id) {
        const newRel = (data.senderId === currentUser.id ? data.relationship : data.reverseRelationship) as RelationshipState;
        if (newRel) {
          setRelState(newRel);
          setProfileUser((prev) => (prev ? { ...prev, friendshipStatus: newRel } : prev));
          showToast(`Relationship updated: ${newRel.replace(/_/g, ' ')}`);
        }
      }
    },
  });

  const { register, handleSubmit, reset, formState: { errors } } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema) as any,
  });

  // ─── Load Profile Data ───────────────────────────────────────────────────────
  const loadProfile = useCallback(() => {
    if (isOwnProfile) {
      if (currentUser) {
        setProfileUser(currentUser);
        setRelState('SELF');
        reset({
          first_name: currentUser.first_name,
          last_name: currentUser.last_name,
          bio: currentUser.bio ?? '',
          university: currentUser.university ?? '',
          department: currentUser.department ?? currentUser.major ?? '',
          year_of_study: currentUser.year_of_study ?? currentUser.yearOfStudy ?? undefined,
          github_url: currentUser.github_url ?? currentUser.github ?? '',
          linkedin_url: currentUser.linkedin_url ?? currentUser.linkedin ?? '',
          portfolio_url: currentUser.portfolio_url ?? currentUser.portfolio ?? '',
        });
        setSkills(currentUser.skills ? currentUser.skills.map((s: any) => typeof s === 'string' ? s : s?.name || '') : []);
        setNotFound(false);
      }
      setLoading(false);
    } else if (queryId) {
      setLoading(true);
      setFetchError(null);
      api.users.getById(queryId).then((res) => {
        if (res.ok && res.id) {
          setProfileUser(res);
          setRelState((res.friendshipStatus as RelationshipState) || 'NOT_FRIEND');
          setNotFound(false);
        } else {
          setNotFound(true);
        }
        setLoading(false);
      }).catch((e: any) => {
        setFetchError(e?.message || 'Failed to load user profile');
        setLoading(false);
      });
    }
  }, [queryId, isOwnProfile, currentUser, reset, setRelState]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // Load Tab Specific Data (Lazy on active tab change)
  useEffect(() => {
    if (!activeUser?.id) return;

    if (activeTab === 'friends' && friendsList.length === 0) {
      setLoadingFriends(true);
      const reqPromise = isOwnProfile
        ? api.friends.list()
        : api.users.getUserFriends(activeUser.id);

      reqPromise.then((res) => {
        if (res.ok && res.friends) setFriendsList(res.friends);
      }).finally(() => setLoadingFriends(false));
    }

    if (activeTab === 'projects' && projectsList.length === 0) {
      setLoadingProjects(true);
      api.projects.list({ owner_id: activeUser.id }).then((res) => {
        if (res.ok && res.projects) setProjectsList(res.projects);
      }).finally(() => setLoadingProjects(false));
    }
  }, [activeTab, activeUser?.id, isOwnProfile, friendsList.length, projectsList.length]);

  // ─── Skill Endorsements ──────────────────────────────────────────────────────
  const handleEndorseSkill = async (skillName: string) => {
    if (!profileUser?.id || isOwnProfile) return;
    const currentCount = endorsedSkills[skillName] ?? 0;
    const isEndorsed = userEndorsedSet.has(skillName);

    setUserEndorsedSet((prev) => {
      const next = new Set(prev);
      if (isEndorsed) next.delete(skillName);
      else next.add(skillName);
      return next;
    });
    setEndorsedSkills((prev) => ({
      ...prev,
      [skillName]: isEndorsed ? Math.max(0, currentCount - 1) : currentCount + 1,
    }));

    try {
      await api.users.endorseSkill(profileUser.id, skillName);
      showToast(isEndorsed ? `Removed endorsement for ${skillName}` : `Endorsed ${skillName}!`);
    } catch {
      setUserEndorsedSet((prev) => {
        const next = new Set(prev);
        if (isEndorsed) next.add(skillName);
        else next.delete(skillName);
        return next;
      });
      setEndorsedSkills((prev) => ({ ...prev, [skillName]: currentCount }));
    }
  };

  // ─── Profile Form Submission ─────────────────────────────────────────────────
  const onSubmit: SubmitHandler<ProfileForm> = async (data) => {
    setSaving(true);
    const updateData: Partial<User> = {
      first_name: data.first_name,
      last_name: data.last_name,
      bio: data.bio ?? undefined,
      university: data.university ?? undefined,
      department: data.department ?? undefined,
      year_of_study: data.year_of_study ?? undefined,
      github_url: data.github_url ?? undefined,
      linkedin_url: data.linkedin_url ?? undefined,
      portfolio_url: data.portfolio_url ?? undefined,
      skills,
    };
    const res = await api.users.update(updateData);
    if (res.ok && res.user) {
      updateUser(res.user);
      setEditing(false);
      showToast('Profile updated successfully');
    }
    setSaving(false);
  };

  if (loading) return <ProfileSkeleton />;

  if (fetchError) return <ProfileLoadError message={fetchError} onRetry={loadProfile} />;
  if (notFound || !activeUser) return <ProfileNotFound />;

  const name = displayName(activeUser ?? undefined);
  const avatarColor = activeUser?.avatar_color || activeUser?.avatarColor || getAvatarColor(activeUser?.id ?? '');
  const bannerImage = activeUser?.banner || activeUser?.banner_image || activeUser?.bannerImage;
  const isVerifiedStudent = activeUser?.is_verified ?? activeUser?.isVerified ?? true;
  const mutualCount = activeUser?.mutualCount ?? 0;
  const mutualFriends = activeUser?.mutualFriends ?? [];

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      {/* Hidden File Inputs for Profile Photo & Banner */}
      {isOwnProfile && (
        <>
          <input
            type="file"
            ref={avatarInputRef}
            onChange={handleAvatarFileChange}
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-label="Upload profile photo"
          />
          <input
            type="file"
            ref={bannerInputRef}
            onChange={handleBannerFileChange}
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            aria-label="Upload cover banner photo"
          />
        </>
      )}

      {/* Upload Error Banner */}
      {uploadError && (
        <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-2xl font-medium flex items-center justify-between shadow-sm">
          <span>{uploadError}</span>
          <button onClick={() => setUploadError(null)} className="p-1 hover:bg-destructive/20 rounded-lg cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ─── Hero Cover & Studio Avatar Dock ─────────────────────────────────── */}
      <div className="relative rounded-3xl overflow-hidden border border-foreground/10 dark:border-foreground/5 bg-card shadow-xl">
        {/* Cover Banner */}
        <div
          className="h-44 sm:h-56 relative overflow-hidden group shadow-inner transition-all"
          style={{
            background: bannerImage
              ? `url(${bannerImage}) center/cover no-repeat`
              : `linear-gradient(135deg, ${avatarColor}44 0%, hsl(var(--background)) 100%)`,
            backgroundColor: avatarColor + '22',
          }}
        >
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              disabled={uploadingBanner}
              className="absolute top-3.5 left-3.5 px-3 py-1.5 surface-floating border border-foreground/20 rounded-xl text-white text-xs font-semibold flex items-center gap-1.5 transition-all shadow-md tap-press cursor-pointer"
              title="Change Cover Banner"
            >
              {uploadingBanner ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <ImagePlus className="w-3.5 h-3.5" />
              )}
              <span>{uploadingBanner ? 'Uploading…' : 'Edit Cover'}</span>
            </button>
          )}
        </div>

        {/* Profile Card Header Info */}
        <div className="px-5 sm:px-7 pb-6 pt-3 relative bg-card/95">
          {/* Avatar Area (Positioned Floating Over Banner) */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-16 sm:-mt-20 mb-3">
            <div className="relative group self-start">
              <div className="ring-4 ring-card rounded-3xl overflow-hidden shadow-2xl bg-card">
                <UserAvatar
                  user={activeUser}
                  size="2xl"
                  showStatus
                  status={activeUser?.online_status === 'online' ? 'online' : 'offline'}
                  interactive
                />
              </div>

              {/* Avatar Upload Button (Hover Overlay for Own Profile) */}
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => avatarInputRef.current?.click()}
                  disabled={uploadingAvatar}
                  className="absolute inset-0 rounded-3xl bg-background/50 text-white opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity backdrop-blur-xs cursor-pointer active:scale-95"
                  title="Upload Profile Picture"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="w-6 h-6 animate-spin text-white" />
                  ) : (
                    <>
                      <Camera className="w-5 h-5 text-white" />
                      <span className="text-[10px] font-bold mt-1">Change</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <ProfileRelationshipActions
              activeUser={activeUser}
              isOwnProfile={isOwnProfile}
              editing={editing}
              relState={relState}
              actionLoading={actionLoading}
              isHoveringSent={isHoveringSent}
              showFriendMenu={showFriendMenu}
              onToggleEdit={() => setEditing(!editing)}
              onSetHoveringSent={setIsHoveringSent}
              onToggleFriendMenu={() => setShowFriendMenu(!showFriendMenu)}
              onSendFriendRequest={handleSendFriendRequest}
              onCancelRequest={handleCancelRequest}
              onAcceptRequest={handleAcceptRequest}
              onRejectRequest={handleRejectRequest}
              onUnfriend={handleUnfriend}
              onUnblock={handleUnblock}
            />
          </div>

          <ProfileIdentity
            user={activeUser}
            name={name}
            isVerifiedStudent={isVerifiedStudent}
            isOwnProfile={isOwnProfile}
            mutualCount={mutualCount}
            mutualFriends={mutualFriends}
          />
        </div>

        <ProfileTabNavigation
          activeTab={activeTab}
          user={activeUser}
          skillCount={skills.length}
          onSelect={setActiveTab}
        />
      </div>

      {/* ─── Edit Profile Form (Expanded on Toggle) ─────────────────────────── */}
      {editing && isOwnProfile && (
        <ProfileEditForm
          register={register as any}
          errors={errors}
          handleSubmit={handleSubmit}
          onSubmit={onSubmit}
          skills={skills}
          setSkills={setSkills}
          saving={saving}
          onCancel={() => setEditing(false)}
        />
      )}

      {/* ─── TAB CONTENT PANELS ──────────────────────────────────────────────── */}

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <ProfileOverviewTab
          activeUser={activeUser}
          currentUser={currentUser}
          isOwnProfile={isOwnProfile}
        />
      )}

      {/* TAB 2: SKILLS & ENDORSEMENTS */}
      {activeTab === 'skills' && (
        <ProfileSkillsTab
          activeUser={activeUser}
          skills={skills}
          endorsedSkills={endorsedSkills}
          userEndorsedSet={userEndorsedSet}
          isOwnProfile={isOwnProfile}
          onEdit={() => setEditing(true)}
          onEndorseSkill={handleEndorseSkill}
        />
      )}

      {/* TAB 3: PROJECTS */}
      {activeTab === 'projects' && (
        <ProfileProjectsTab
          projectsList={projectsList}
          loadingProjects={loadingProjects}
          isOwnProfile={isOwnProfile}
        />
      )}

      {/* TAB 4: FRIENDS & CONNECTIONS */}
      {activeTab === 'friends' && (
        <ProfileFriendsTab
          friendsList={friendsList}
          loadingFriends={loadingFriends}
          friendCount={activeUser?.friendCount ?? 0}
        />
      )}

      {/* ─── Floating Confirmation Toast ────────────────────────────────────── */}
      <AnimatePresence>
        {toastMsg && (
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 20, scale: 0.95 }}
            className="fixed bottom-6 right-6 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-2xl surface-floating border border-foreground/10 text-white text-xs font-semibold shadow-2xl"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{toastMsg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

