'use client';

// ─── Squads & Campus Communities Hub ──────────────────────────────────────────

import { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Search,
  X,
  AlertCircle,
  Rocket,
  Landmark,
  Star,
  Layers,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useCallStore } from '@/lib/callStore';
import { useSocket } from '@/hooks/useSocket';
import { JoinRequestModal } from '@/components/teams/JoinRequestModal';
import { TeamHubCard } from '@/features/teams/components/TeamHubCard';
import { cn } from '@/lib/utils';
import type { Team } from '@/types';

type HubTab = 'squads' | 'communities' | 'mine';

const CATEGORIES = [
  'All',
  'Coursework & Capstones',
  'Engineering',
  'AI / Data',
  'Web3',
  'Design',
  'Competitive Programming',
  'General',
];

export default function TeamsHubPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get('search') || searchParams?.get('q') || '';
  const { user: currentUser } = useAuthStore();
  const { startCall: triggerLiveKitCall } = useCallStore();
  const socket = useSocket({
    onStatsInvalidate: ({ section }) => {
      if (!section || section === 'teams' || section === 'all') {
        loadData(true);
      }
    },
  });

  // Navigation & Filter States
  const [activeTab, setActiveTab] = useState<HubTab>('squads');
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState('All');

  // Sync if URL search param changes
  useEffect(() => {
    const q = searchParams?.get('search') || searchParams?.get('q');
    if (q !== null && q !== undefined) {
      setSearch(q);
      setDebouncedSearch(q.trim());
    }
  }, [searchParams]);

  // Teams Data States
  const [teams, setTeams] = useState<Team[]>([]);
  const [myTeams, setMyTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Join Flow States
  const [selectedTeamForJoin, setSelectedTeamForJoin] = useState<Team | null>(null);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [pendingOverrides, setPendingOverrides] = useState<Record<string, boolean>>({});
  const [memberOverrides, setMemberOverrides] = useState<Record<string, boolean>>({});

  // Debounce search input (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Fetch Teams according to tab & filters
  const loadData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      if (activeTab === 'mine') {
        const res = await api.teams.myTeams();
        if (res.ok && res.teams) {
          setMyTeams(res.teams);
        } else {
          setError('Could not load your memberships.');
        }
      } else {
        const typeParam = activeTab === 'communities' ? 'community' : 'team';
        const catParam =
          selectedCategory !== 'All'
            ? activeTab === 'communities'
              ? `community:${selectedCategory}`
              : selectedCategory
            : undefined;

        const res = await api.teams.getAll({
          type: typeParam,
          search: debouncedSearch || undefined,
          category: catParam,
          limit: 30,
        });

        const list: Team[] = Array.isArray(res)
          ? res
          : (res as any)?.teams || [];

        setTeams(list);
      }
    } catch (err: any) {
      setError(err?.message || 'An error occurred while loading squads.');
    } finally {
      setLoading(false);
    }
  }, [activeTab, debouncedSearch, selectedCategory]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Group Video Calls via LiveKit
  const handleStartTeamCall = (team: Team) => {
    triggerLiveKitCall({
      scope: 'team',
      targetId: team.id,
      callType: 'video',
      targetTeam: team,
      socketEmit: (ev, data) => socket.socket?.emit(ev, data),
    });
  };

  // Trigger Join Request Modal
  const openJoinModal = (team: Team) => {
    setSelectedTeamForJoin(team);
    setIsJoinModalOpen(true);
  };

  // Submit Join Request with pitch message
  const handleJoinSubmit = async (message: string) => {
    if (!selectedTeamForJoin) return;
    const teamId = selectedTeamForJoin.id;

    const res = await api.teams.join(teamId, { message });
    if (res.ok) {
      if (res.joined) {
        // Instantly joined public community
        setMemberOverrides((prev) => ({ ...prev, [teamId]: true }));
      } else {
        // Pending approval by leader
        setPendingOverrides((prev) => ({ ...prev, [teamId]: true }));
      }
    } else {
      throw new Error((res as any)?.error || 'Failed to submit join request');
    }
  };

  // Filter displayed teams for client-side category/search refinements if needed
  const activeList = activeTab === 'mine' ? myTeams : teams;
  const filteredList = activeList.filter((t) => {
    if (activeTab === 'mine') {
      if (!debouncedSearch) return true;
      const q = debouncedSearch.toLowerCase();
      return (
        t.name.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
      );
    }
    return true; // Already filtered server-side via API parameters
  });

  return (
    <div className="min-h-screen pb-20 space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      {/* ─── Hero Header & Creation CTA ────────────────────────────────────── */}
      <div className="pt-2 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold mb-2">
            <Rocket className="w-3.5 h-3.5" />
            <span>Collaboration & Campus Ecosystem</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Squads & Communities Hub
          </h1>
          <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
            Form cross-disciplinary hackathon squads, join specialized campus chapters, and build
            production systems with fellow university builders.
          </p>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-3">
          <Link
            href="/teams/create"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-primary text-primary-foreground text-xs font-bold shadow-md shadow-primary/25 hover:bg-primary/90 tap-press transition-all cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Create Squad or Hub</span>
          </Link>
        </div>
      </div>

      {/* ─── Three-Tier Segmented Hub Navigation ────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-border/60 pb-4">
        <div className="inline-flex p-1.5 rounded-2xl bg-muted/50 border border-border/80 backdrop-blur-md self-start">
          <button
            onClick={() => {
              setActiveTab('squads');
              setSelectedCategory('All');
            }}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none',
              activeTab === 'squads'
                ? 'bg-card text-foreground shadow-sm shadow-black/10 dark:shadow-white/5 border border-border/60'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Rocket className="w-3.5 h-3.5 text-primary" />
            <span>Active Squads</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('communities');
              setSelectedCategory('All');
            }}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none',
              activeTab === 'communities'
                ? 'bg-card text-foreground shadow-sm shadow-black/10 dark:shadow-white/5 border border-border/60'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Landmark className="w-3.5 h-3.5 text-indigo-500" />
            <span>Campus Communities</span>
          </button>

          <button
            onClick={() => setActiveTab('mine')}
            className={cn(
              'inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none',
              activeTab === 'mine'
                ? 'bg-card text-foreground shadow-sm shadow-black/10 dark:shadow-white/5 border border-border/60'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Star className="w-3.5 h-3.5 text-amber-500" />
            <span>My Memberships</span>
          </button>
        </div>

        {/* Quick Result Indicator */}
        <div className="text-xs text-muted-foreground font-medium self-end sm:self-center">
          Showing <span className="font-bold text-foreground">{filteredList.length}</span>{' '}
          {activeTab === 'communities' ? 'communities' : 'squads'}
        </div>
      </div>

      {/* ─── Search & Category Pill Strip ─────────────────────────────────── */}
      <div className="space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground/70" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === 'communities'
                ? 'Search campus communities, tech chapters, or university clubs...'
                : 'Search squads by project name, tech stack, or mission...'
            }
            className="w-full pl-11 pr-10 py-3 rounded-2xl bg-card/90 border border-border/80 focus:border-primary focus:ring-4 focus:ring-primary/15 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/60 shadow-xs transition-all outline-hidden"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Category Filter Chips (Active for Squads and Communities tabs) */}
        {activeTab !== 'mine' && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'px-3.5 py-1.5 rounded-xl text-xs font-semibold border shrink-0 transition-all cursor-pointer select-none',
                    isSelected
                      ? 'bg-primary text-primary-foreground border-primary shadow-xs shadow-primary/30'
                      : 'bg-card/70 border-border/60 text-muted-foreground hover:text-foreground hover:border-border'
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ─── Studio Grid Display ─────────────────────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-80 rounded-3xl bg-muted/40 border border-border/40 animate-pulse p-5"
            />
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-16 bg-rose-500/5 border border-rose-500/20 rounded-3xl p-5 sm:p-8 space-y-3">
          <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
          <h3 className="font-bold text-foreground text-base">{error}</h3>
          <button
            onClick={() => loadData(false)}
            className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer"
          >
            Retry Loading
          </button>
        </div>
      ) : filteredList.length === 0 ? (
        <div className="text-center py-20 bg-card/40 border border-dashed border-border/80 rounded-3xl p-5 sm:p-8 space-y-4">
          <Layers className="w-12 h-12 text-muted-foreground/40 mx-auto" />
          <div className="space-y-1">
            <h3 className="font-bold text-base text-foreground">
              {activeTab === 'mine'
                ? "You haven't joined any squads or communities yet"
                : 'No squads or communities match your search'}
            </h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
              {activeTab === 'mine'
                ? 'Explore active squads recruiting developers or discover student-run chapters on campus.'
                : 'Try clearing your search term or switching categories to discover more hubs.'}
            </p>
          </div>
          {activeTab === 'mine' ? (
            <button
              onClick={() => setActiveTab('squads')}
              className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
            >
              Browse Active Squads
            </button>
          ) : (
            (search || selectedCategory !== 'All') && (
              <button
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('All');
                }}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
              >
                Clear All Filters
              </button>
            )
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredList.map((team) => {
            const isLeader =
              currentUser?.id === team.leader_id ||
              team.isLeader ||
              team.is_leader ||
              (team as any).myRole === 'leader';
            const isMember = Boolean(
              memberOverrides[team.id] ||
                isLeader ||
                team.isMember ||
                team.is_member
            );
            const hasPending = Boolean(
              pendingOverrides[team.id] ||
                team.hasPendingRequest ||
                team.has_pending_request
            );

            return (
              <TeamHubCard
                key={team.id}
                team={team}
                isMember={isMember}
                hasPending={hasPending}
                onStartCall={handleStartTeamCall}
                onOpenJoin={openJoinModal}
              />
            );
          })}
        </div>
      )}

      {/* ─── Interactive Join Pitch Modal ─────────────────────────────────── */}
      <JoinRequestModal
        team={selectedTeamForJoin}
        isOpen={isJoinModalOpen}
        onClose={() => {
          setIsJoinModalOpen(false);
          setSelectedTeamForJoin(null);
        }}
        onSubmit={handleJoinSubmit}
      />
    </div>
  );
}

