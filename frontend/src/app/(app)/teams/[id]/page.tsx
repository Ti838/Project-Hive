'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Users, Video, ArrowLeft, MessageSquare, Settings, ShieldCheck,
  AlertTriangle, GraduationCap, BookOpen,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useCallStore } from '@/lib/callStore';
import { useSocket } from '@/hooks/useSocket';
import { getInitials, getAvatarColor, cn } from '@/lib/utils';
import { TeamClassworkView } from '@/components/teams/TeamClassworkView';
import { TeamDocsView } from '@/components/teams/TeamDocsView';
import { TeamChatTab } from '@/components/teams/TeamChatTab';
import { TeamOverviewTab } from '@/features/teams/components/TeamOverviewTab';
import { TeamSettingsTab } from '@/features/teams/components/TeamSettingsTab';
import { TeamJoinRequestsDrawer } from '@/features/teams/components/TeamJoinRequestsDrawer';
import { TransferLeadershipModal } from '@/features/teams/components/TransferLeadershipModal';
import type { Message } from '@/types';

type WorkspaceTab = 'overview' | 'classwork' | 'chat' | 'docs' | 'settings';

const QUICK_EMOJIS = ['ðŸ˜€', 'ðŸ˜‚', 'ðŸ”¥', 'ðŸš€', 'ðŸ‘', 'ðŸ‘', 'â¤ï¸', 'ðŸŽ‰', 'ðŸ’¡', 'ðŸ’¯', 'ðŸ¤', 'âš¡'];

export default function TeamWorkspacePage() {
  const params = useParams();
  const teamId = params?.id as string;
  const router = useRouter();
  const { user } = useAuthStore();
  const { startCall: triggerLiveKitCall } = useCallStore();

  const [team, setTeam] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');

  const [showRequestsDrawer, setShowRequestsDrawer] = useState(false);
  const [joinRequests, setJoinRequests] = useState<any[]>([]);
  const [loadingRequests, setLoadingRequests] = useState(false);

  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferring, setTransferring] = useState(false);

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputMessage, setInputMessage] = useState('');
  const [imageAttachment, setImageAttachment] = useState<string | null>(null);
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [editDescription, setEditDescription] = useState('');
  const [isOpenHiring, setIsOpenHiring] = useState(true);
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  const isLeader = team?.leader_id === user?.id || team?.leader?.id === user?.id;
  const isMember = isLeader || team?.team_members?.some((m: any) => m.user_id === user?.id || m.user?.id === user?.id);

  const socket = useSocket({
    onMessage: (msg: any) => {
      if (msg.roomId === teamId || msg.roomId === `team:${teamId}` || msg.room_id === teamId) {
        setMessages((prev) => {
          if (msg.id && prev.some((existing) => existing.id === msg.id)) {
            return prev;
          }
          return [...prev, {
            id: msg.id,
            room_id: teamId,
            sender_id: msg.sender?.id || msg.sender_id,
            content: msg.content,
            type: msg.type || 'text',
            created_at: msg.createdAt || msg.created_at || new Date().toISOString(),
            sender: msg.sender,
          }];
        });
      }
    },
  });

  const loadTeam = useCallback(async () => {
    if (!teamId) return;
    try {
      const data = await api.teams.getById(teamId);
      if (data && !('error' in data)) {
        setTeam(data);
        setEditDescription((data as any).description || '');
        setIsOpenHiring((data as any).is_open !== false);
        setTags((data as any).tags || []);
      }
    } catch (err) {
      console.error('Failed to load team workspace:', err);
    } finally {
      setLoading(false);
    }
  }, [teamId]);

  const loadRequests = useCallback(async () => {
    if (!teamId || !isLeader) return;
    setLoadingRequests(true);
    try {
      const res: any = await api.teams.getRequests(teamId);
      const list = Array.isArray(res) ? res : res?.requests || [];
      setJoinRequests(list);
    } catch (e) {
      console.warn('Could not fetch requests:', e);
    } finally {
      setLoadingRequests(false);
    }
  }, [teamId, isLeader]);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  useEffect(() => {
    if (isLeader) loadRequests();
  }, [isLeader, loadRequests]);

  useEffect(() => {
    if (!teamId || !isMember) return;
    let active = true;
    api.messages.getTeamMessages(teamId, 50, 0)
      .then((res) => {
        if (!active || !res) return;
        const list = Array.isArray(res.messages) ? res.messages : [];
        setMessages(list);
      })
      .catch((err) => {
        console.warn('Could not load team chat history:', err);
      });
    return () => {
      active = false;
    };
  }, [teamId, isMember]);

  useEffect(() => {
    const s = socket.socket;
    if (!s || !teamId || !isMember) return;

    s.emit('join:room', { roomId: teamId });

    const onUpdated = (msg: any) => {
      if (!msg?.id) return;
      setMessages((prev) => prev.map((m) => (m.id === msg.id ? { ...m, content: msg.content ?? m.content } : m)));
    };
    const onDeleted = (payload: any) => {
      const id = payload?.id || payload?.messageId;
      if (!id) return;
      setMessages((prev) => prev.filter((m) => m.id !== id));
    };
    const onRevoked = () => {
      useAuthStore.getState().logout();
      router.replace('/login');
    };
    const onNotificationsRefresh = () => {
      window.dispatchEvent(new CustomEvent('notifications:refresh'));
    };
    const onProjectChanged = () => {
      loadTeam();
    };

    s.on('message:updated', onUpdated);
    s.on('message:deleted', onDeleted);
    s.on('session:revoked', onRevoked);
    s.on('notifications:refresh', onNotificationsRefresh);
    s.on('project:changed', onProjectChanged);

    return () => {
      s.off('message:updated', onUpdated);
      s.off('message:deleted', onDeleted);
      s.off('session:revoked', onRevoked);
      s.off('notifications:refresh', onNotificationsRefresh);
      s.off('project:changed', onProjectChanged);
      s.emit('leave:room', { roomId: teamId });
    };
  }, [socket.socket, teamId, isMember, loadTeam, router]);

  useEffect(() => {
    if (activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, activeTab]);

  const handleStartCall = () => {
    if (!team) return;
    triggerLiveKitCall({
      scope: 'team',
      targetId: team.id,
      callType: 'video',
      targetTeam: team,
      socketEmit: (ev, data) => socket.socket?.emit(ev, data),
    });
  };

  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if ((!inputMessage.trim() && !imageAttachment) || sendingMessage) return;

    setSendingMessage(true);
    let content = inputMessage.trim();
    let type: 'text' | 'image' = 'text';

    if (imageAttachment) {
      type = 'image';
      content = JSON.stringify({ type: 'image', url: imageAttachment, caption: content });
    }

    try {
      if (socket.socket?.connected) {
        socket.socket.emit('message:send', {
          teamId,
          roomId: teamId,
          content,
          type,
        });
      } else {
        const sent = await api.messages.sendTeamMessage({
          roomId: teamId,
          content,
          type,
        });
        if (sent && !sent.error && sent.id) {
          const normalizedMsg: Message = {
            id: sent.id,
            room_id: sent.room_id || teamId,
            sender_id: sent.sender_id,
            content: sent.content,
            type: sent.type || 'text',
            created_at: sent.created_at || new Date().toISOString(),
            sender: sent.sender,
          };
          setMessages((prev) => (prev.some((m) => m.id === normalizedMsg.id) ? prev : [...prev, normalizedMsg]));
        }
      }

      setInputMessage('');
      setImageAttachment(null);
      setShowEmojiPicker(false);
    } catch (err) {
      console.error('Failed to send team message:', err);
    } finally {
      setSendingMessage(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) {
          const reader = new FileReader();
          reader.onload = (uploadEvent) => {
            if (uploadEvent.target?.result) {
              setImageAttachment(uploadEvent.target.result as string);
            }
          };
          reader.readAsDataURL(file);
        }
        break;
      }
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'accept' | 'reject') => {
    await api.teams.respondToRequest(teamId, requestId, action);
    setJoinRequests((prev) => prev.filter((r) => r.id !== requestId));
    loadTeam();
  };

  const handleKickMember = async (memberId: string) => {
    if (!confirm('Are you sure you want to remove this member from the squad?')) return;
    await api.teams.kickMember(teamId, memberId);
    loadTeam();
  };

  const handleTransferLeadership = async () => {
    if (!transferTarget) return;
    setTransferring(true);
    try {
      const res = await api.teams.transferLeadership(teamId, transferTarget.id);
      if (res && res.ok) {
        setTransferTarget(null);
        loadTeam();
      } else {
        alert(res?.message || 'Failed to transfer leadership');
      }
    } catch (err: any) {
      alert(err.message || 'Error transferring leadership');
    } finally {
      setTransferring(false);
    }
  };

  const handleLeaveTeam = async () => {
    if (!confirm('Are you sure you want to leave this squad?')) return;
    await api.teams.leave(teamId);
    router.push('/teams');
  };

  const handleSaveSettings = async () => {
    setSavingSettings(true);
    await api.teams.update(teamId, {
      description: editDescription,
      is_open: isOpenHiring,
      tags,
    } as any);
    setSavingSettings(false);
    loadTeam();
    alert('Squad settings updated successfully!');
  };

  const handleDeleteTeam = async () => {
    if (!confirm('Are you sure you want to permanently delete this squad? This action cannot be undone.')) return;
    await api.teams.delete(teamId);
    router.push('/teams');
  };

  const addTag = () => {
    const val = tagInput.trim().replace(/^#/, '');
    if (val && !tags.includes(val)) {
      setTags([...tags, val]);
      setTagInput('');
    }
  };

  const removeTag = (t: string) => {
    setTags(tags.filter((tag) => tag !== t));
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs text-muted-foreground font-medium">Opening squad workspaceâ€¦</p>
        </div>
      </div>
    );
  }

  if (!team) {
    return (
      <div className="p-8 text-center max-w-md mx-auto space-y-4">
        <AlertTriangle className="w-10 h-10 text-destructive mx-auto" />
        <h2 className="text-lg font-bold">Squad Not Found</h2>
        <p className="text-xs text-muted-foreground">This squad may have been disbanded or removed.</p>
        <Link href="/teams" className="inline-block px-4 py-2 bg-primary text-primary-foreground text-xs font-semibold rounded-xl">
          Back to Teams
        </Link>
      </div>
    );
  }

  const memberCount = team.team_members?.length || 1;
  const maxSize = team.max_size || team.max_members || 5;
  const isFull = memberCount >= maxSize;
  const isActivelyRecruiting = team.is_open !== false && !isFull;

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      <div className="border-b border-border bg-card/60 backdrop-blur-md px-4 sm:px-8 py-3 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/teams"
              className="p-2 rounded-xl bg-muted hover:bg-accent text-muted-foreground hover:text-foreground transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <span className="text-xs font-semibold text-muted-foreground hidden sm:inline">Squad Workspace</span>
            <span className="text-muted-foreground/40 hidden sm:inline">/</span>
            <span className="text-xs font-bold text-foreground truncate">{team.name}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isLeader && (
              <button
                onClick={() => setShowRequestsDrawer(true)}
                className="relative flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-muted hover:bg-accent text-xs font-semibold border border-border transition-colors tap-press"
              >
                <Users className="w-3.5 h-3.5 text-primary" />
                <span className="hidden sm:inline">Join Requests</span>
                {joinRequests.length > 0 && (
                  <span className="w-5 h-5 rounded-full bg-amber-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                    {joinRequests.length}
                  </span>
                )}
              </button>
            )}

            {!isLeader && isMember && (
              <button
                onClick={handleLeaveTeam}
                className="px-3 py-1.5 rounded-xl bg-destructive/10 text-destructive text-xs font-semibold hover:bg-destructive/20 transition-colors"
              >
                Leave Squad
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="relative border-b border-border bg-card overflow-hidden">
        <div
          className="h-36 sm:h-48 w-full relative bg-cover bg-center"
          style={{
            backgroundImage: `linear-gradient(135deg, rgba(15, 23, 42, 0.95), rgba(30, 41, 59, 0.85)), radial-gradient(circle at 20% 50%, ${team.avatar_color || '#3b82f6'}44, transparent 70%)`,
          }}
        >
          <div className="absolute inset-0 bg-grid-white/[0.03] bg-[size:24px_24px]" />
          <div className="absolute bottom-3 right-4 sm:right-8 flex items-center gap-2">
            <span className="text-[11px] font-mono text-foreground/60 bg-background/40 backdrop-blur-md px-2.5 py-1 rounded-lg border border-foreground/10">
              Capacity: {memberCount}/{maxSize}
            </span>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 sm:px-8 pb-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-14 sm:-mt-16">
            <div className="flex flex-col sm:flex-row items-start sm:items-end gap-4">
              <div
                className="w-24 h-24 sm:w-28 sm:h-28 rounded-3xl flex items-center justify-center text-white font-extrabold text-3xl shadow-xl border-4 border-background shrink-0 relative overflow-hidden"
                style={{ backgroundColor: team.avatar_color || getAvatarColor(team.id) }}
              >
                {getInitials(team.name)}
                <div className="absolute inset-0 bg-gradient-to-t from-black/30 to-transparent pointer-events-none" />
              </div>

              <div className="space-y-1 sm:mb-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl sm:text-2xl font-black tracking-tight">{team.name}</h1>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30">
                    {team.category || 'Tech Squad'}
                  </span>
                  {isActivelyRecruiting ? (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                      Actively Recruiting
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
                      {isFull ? 'Squad Full' : 'Roster Closed'}
                    </span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground flex items-center gap-2">
                  <span>Led by</span>
                  <Link
                    href={`/profile/${team.leader_id || team.leader?.id}`}
                    className="font-semibold text-foreground hover:text-primary transition-colors flex items-center gap-1"
                  >
                    <span>{team.leader ? `${team.leader.first_name} ${team.leader.last_name}` : 'Squad Leader'}</span>
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-500" />
                  </Link>
                  <span>Â·</span>
                  <span>{memberCount} Active Members</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:mb-1">
              <button
                onClick={handleStartCall}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 tap-press transition-all shadow-md shadow-primary/20"
              >
                <Video className="w-4 h-4" />
                <span>Start Squad Call</span>
              </button>

              {isLeader && (
                <button
                  onClick={() => setActiveTab('settings')}
                  className="p-2.5 rounded-xl bg-muted hover:bg-accent text-muted-foreground hover:text-foreground border border-border transition-colors tap-press"
                  title="Squad Settings"
                >
                  <Settings className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-border bg-card/40 px-4 sm:px-8">
          <div className="max-w-6xl mx-auto flex items-center gap-2 overflow-x-auto py-2.5">
            {[
              { id: 'overview', label: 'Roster & Overview', icon: Users },
              { id: 'classwork', label: 'Academic & Sprints', icon: GraduationCap },
              { id: 'chat', label: 'Squad Chat', icon: MessageSquare, badge: messages.length > 0 ? messages.length : undefined },
              { id: 'docs', label: 'Wiki & Specs', icon: BookOpen },
              ...(isLeader ? [{ id: 'settings', label: 'Recruitment & Settings', icon: Settings }] : []),
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as WorkspaceTab)}
                  className={cn(
                    'flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all tap-press',
                    active
                      ? 'bg-primary text-primary-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <main className="max-w-6xl mx-auto p-4 sm:p-8">
        {activeTab === 'overview' && (
          <TeamOverviewTab
            team={team}
            memberCount={memberCount}
            maxSize={maxSize}
            isLeader={isLeader}
            onSelectTransferTarget={setTransferTarget}
            onKickMember={handleKickMember}
          />
        )}

        {activeTab === 'classwork' && (
          <TeamClassworkView
            teamId={teamId}
            team={team}
            isLeader={isLeader}
            isMember={isMember}
            onUpdate={loadTeam}
          />
        )}

        {activeTab === 'chat' && (
          <TeamChatTab
            team={team}
            memberCount={memberCount}
            messages={messages}
            user={user}
            messagesEndRef={messagesEndRef}
            imageAttachment={imageAttachment}
            setImageAttachment={setImageAttachment}
            showEmojiPicker={showEmojiPicker}
            setShowEmojiPicker={setShowEmojiPicker}
            inputMessage={inputMessage}
            setInputMessage={setInputMessage}
            handlePaste={handlePaste}
            handleSendMessage={handleSendMessage}
            fileInputRef={fileInputRef}
            quickEmojis={QUICK_EMOJIS}
          />
        )}

        {activeTab === 'docs' && (
          <TeamDocsView
            teamId={teamId}
            team={team}
            isLeader={isLeader}
            isMember={isMember}
            onUpdate={loadTeam}
          />
        )}

        {activeTab === 'settings' && isLeader && (
          <TeamSettingsTab
            isOpenHiring={isOpenHiring}
            setIsOpenHiring={setIsOpenHiring}
            editDescription={editDescription}
            setEditDescription={setEditDescription}
            tagInput={tagInput}
            setTagInput={setTagInput}
            tags={tags}
            onAddTag={addTag}
            onRemoveTag={removeTag}
            onSaveSettings={handleSaveSettings}
            savingSettings={savingSettings}
            onDeleteTeam={handleDeleteTeam}
          />
        )}
      </main>

      <TeamJoinRequestsDrawer
        open={showRequestsDrawer}
        onClose={() => setShowRequestsDrawer(false)}
        loading={loadingRequests}
        joinRequests={joinRequests}
        onRespond={handleRespondRequest}
      />

      <TransferLeadershipModal
        target={transferTarget}
        transferring={transferring}
        onCancel={() => setTransferTarget(null)}
        onConfirm={handleTransferLeadership}
      />
    </div>
  );
}
