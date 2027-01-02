'use client';

import { useEffect } from 'react';
import { Users, Sparkles } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { StudentDirectoryCard } from '@/components/people/StudentDirectoryCard';
import { PeopleFilterPanel } from '@/features/people/components/PeopleFilterPanel';
import { RecommendedPeersShelf } from '@/features/people/components/RecommendedPeersShelf';
import { usePeopleDirectory } from '@/features/people/hooks/usePeopleDirectory';

export default function PeoplePage() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams?.get('search') || searchParams?.get('q') || '';

  const {
    currentUser,
    searchInput,
    setSearchInput,
    setDebouncedSearch,
    selectedMajor,
    setSelectedMajor,
    selectedUniversity,
    setSelectedUniversity,
    selectedSkill,
    setSelectedSkill,
    availableOnly,
    setAvailableOnly,
    page,
    setPage,
    totalPages,
    totalCount,
    people,
    recommended,
    loading,
    relOverrides,
    actionLoading,
    endorsedSkillKeys,
    hasActiveFilters,
    resetFilters,
    handleConnect,
    handleCancelRequest,
    handleAcceptRequest,
    handleDeclineRequest,
    handleToggleEndorse,
  } = usePeopleDirectory(initialSearch);

  useEffect(() => {
    const q = searchParams?.get('search') || searchParams?.get('q');
    if (q !== null && q !== undefined) {
      setSearchInput(q);
      setDebouncedSearch(q.trim());
    }
  }, [searchParams, setSearchInput, setDebouncedSearch]);

  return (
    <div className="min-h-screen pb-16 space-y-8 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
      <div className="pt-2 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold mb-2">
              <Sparkles className="w-3.5 h-3.5 animate-pulse" />
              <span>Campus Talent Graph &amp; Teammates</span>
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Student Discovery Directory
            </h1>
            <p className="text-sm text-muted-foreground mt-1 max-w-2xl leading-relaxed">
              Find cross-campus collaborators, complement your technical skillsets, and assemble
              high-performance project squads.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto bg-card/80 border border-border/80 rounded-2xl px-4 py-2.5 shadow-2xs">
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
            <div className="text-xs">
              <span className="font-bold text-foreground">
                {totalCount} Verified Student{totalCount === 1 ? '' : 's'}
              </span>
              <p className="text-[10px] text-muted-foreground">Active in network</p>
            </div>
          </div>
        </div>

        <PeopleFilterPanel
          searchInput={searchInput}
          setSearchInput={setSearchInput}
          selectedMajor={selectedMajor}
          setSelectedMajor={setSelectedMajor}
          selectedUniversity={selectedUniversity}
          setSelectedUniversity={setSelectedUniversity}
          selectedSkill={selectedSkill}
          setSelectedSkill={setSelectedSkill}
          availableOnly={availableOnly}
          setAvailableOnly={setAvailableOnly}
          hasActiveFilters={hasActiveFilters}
          onResetFilters={resetFilters}
          onPageReset={() => setPage(1)}
        />
      </div>

      {!hasActiveFilters && (
        <RecommendedPeersShelf
          recommended={recommended}
          currentUserId={currentUser?.id}
          relOverrides={relOverrides}
          actionLoading={actionLoading}
          onConnect={handleConnect}
          onCancelRequest={handleCancelRequest}
        />
      )}

      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-foreground tracking-tight">
            {hasActiveFilters ? 'Filtered Students' : 'Explore All Students'}
          </h2>
          <span className="text-xs text-muted-foreground">
            Page {page} of {totalPages}
          </span>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="h-56 rounded-3xl bg-muted/40 border border-border/40 animate-pulse p-5"
              />
            ))}
          </div>
        ) : people.length === 0 ? (
          <div className="text-center py-20 bg-card/40 border border-dashed border-border/80 rounded-3xl p-5 sm:p-8 space-y-4">
            <Users className="w-12 h-12 text-muted-foreground/40 mx-auto" />
            <div className="space-y-1">
              <h3 className="font-bold text-base text-foreground">No students match your criteria</h3>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Try clearing active skill filters or selecting &quot;All Majors&quot; to expand your campus discovery.
              </p>
            </div>
            {hasActiveFilters && (
              <button
                onClick={resetFilters}
                className="px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all cursor-pointer shadow-xs"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {people.map((student) => (
              <StudentDirectoryCard
                key={student.id}
                student={student}
                currentUser={currentUser}
                relState={relOverrides[student.id] || student.friendshipStatus || 'NOT_FRIEND'}
                isSelf={currentUser?.id === student.id}
                actionLoading={Boolean(actionLoading[student.id])}
                endorsedSkillKeys={endorsedSkillKeys}
                onConnect={handleConnect}
                onCancelRequest={handleCancelRequest}
                onAcceptRequest={handleAcceptRequest}
                onDeclineRequest={handleDeclineRequest}
                onToggleEndorse={handleToggleEndorse}
              />
            ))}
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-6">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1 || loading}
              className="px-4 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
            >
              Previous
            </button>
            <span className="text-xs text-muted-foreground px-2">
              Page {page} of {totalPages}
            </span>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages || loading}
              className="px-4 py-2 rounded-xl border border-border bg-card text-xs font-semibold text-foreground hover:bg-muted disabled:opacity-40 transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
