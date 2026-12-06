'use client';

// People directory hook: search/filter state, pagination, recommendations, and friend requests.

import { useEffect, useState, useCallback } from 'react';
import { api } from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import { useSocket } from '@/hooks/useSocket';
import type { RelationshipState, User } from '@/types';

export function usePeopleDirectory(initialSearch: string) {
  const { user: currentUser } = useAuthStore();
  const { socket } = useSocket();

  const [searchInput, setSearchInput] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [selectedMajor, setSelectedMajor] = useState('All Majors');
  const [selectedUniversity, setSelectedUniversity] = useState('All Campuses');
  const [selectedSkill, setSelectedSkill] = useState<string | null>(null);
  const [availableOnly, setAvailableOnly] = useState(false);

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [people, setPeople] = useState<User[]>([]);
  const [recommended, setRecommended] = useState<Array<User & { reason?: string }>>([]);
  const [loading, setLoading] = useState(true);

  const [relOverrides, setRelOverrides] = useState<Record<string, RelationshipState>>({});
  const [actionLoading, setActionLoading] = useState<Record<string, boolean>>({});
  const [endorsedSkillKeys, setEndorsedSkillKeys] = useState<Set<string>>(new Set());

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let isMounted = true;
    api.users
      .getRecommended()
      .then((res) => {
        if (isMounted && res.ok && res.users) {
          setRecommended(res.users);
        }
      })
      .catch((err) => {
        console.error('Failed to load recommended peers:', err);
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const loadPeople = useCallback(
    async (currentPage = 1) => {
      setLoading(true);
      try {
        const majorParam = selectedMajor !== 'All Majors' ? selectedMajor : undefined;
        const uniParam = selectedUniversity !== 'All Campuses' ? selectedUniversity : undefined;
        const skillParam = selectedSkill || undefined;
        const statusParam = availableOnly ? 'available' : undefined;

        const res = await api.users.getPeople({
          search: debouncedSearch || undefined,
          major: majorParam,
          university: uniParam,
          skill: skillParam,
          status: statusParam,
          page: currentPage,
          limit: 18,
        });

        if (res.ok && res.users) {
          setPeople(res.users);
          setTotalCount(res.total || res.users.length);
          setTotalPages(res.pages || 1);
        }
      } catch (err) {
        console.error('Error fetching people directory:', err);
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, selectedMajor, selectedUniversity, selectedSkill, availableOnly]
  );

  useEffect(() => {
    loadPeople(page);
  }, [loadPeople, page]);

  useEffect(() => {
    if (!socket) return;

    const handleRelationshipUpdate = (data: {
      senderId?: string;
      receiverId?: string;
      relationship?: RelationshipState;
      reverseRelationship?: RelationshipState;
    }) => {
      const myId = currentUser?.id;
      if (!myId) return;

      if (data.senderId === myId && data.receiverId) {
        setRelOverrides((prev) => ({
          ...prev,
          [data.receiverId!]: data.relationship || 'NOT_FRIEND',
        }));
      } else if (data.receiverId === myId && data.senderId) {
        setRelOverrides((prev) => ({
          ...prev,
          [data.senderId!]: data.reverseRelationship || 'NOT_FRIEND',
        }));
      }
    };

    socket.on('social:relationship-update', handleRelationshipUpdate);
    return () => {
      socket.off('social:relationship-update', handleRelationshipUpdate);
    };
  }, [socket, currentUser?.id]);

  const runRelationshipAction = async (
    targetId: string,
    optimisticState: RelationshipState,
    rollbackState: RelationshipState,
    actionFn: () => Promise<{ ok: boolean }>
  ) => {
    if (actionLoading[targetId]) return;
    setActionLoading((prev) => ({ ...prev, [targetId]: true }));
    setRelOverrides((prev) => ({ ...prev, [targetId]: optimisticState }));

    try {
      const res = await actionFn();
      if (!res.ok) {
        setRelOverrides((prev) => ({ ...prev, [targetId]: rollbackState }));
      }
    } catch {
      setRelOverrides((prev) => ({ ...prev, [targetId]: rollbackState }));
    } finally {
      setActionLoading((prev) => ({ ...prev, [targetId]: false }));
    }
  };

  const handleConnect = (targetId: string) =>
    runRelationshipAction(targetId, 'REQUEST_SENT', 'NOT_FRIEND', () => api.friends.requests.send(targetId));

  const handleCancelRequest = (targetId: string) =>
    runRelationshipAction(targetId, 'NOT_FRIEND', 'REQUEST_SENT', () => api.friends.requests.cancel(targetId));

  const handleAcceptRequest = (targetId: string) =>
    runRelationshipAction(targetId, 'FRIEND', 'REQUEST_RECEIVED', () => api.friends.requests.accept(targetId));

  const handleDeclineRequest = (targetId: string) =>
    runRelationshipAction(targetId, 'NOT_FRIEND', 'REQUEST_RECEIVED', () => api.friends.requests.reject(targetId));

  const handleToggleEndorse = async (e: React.MouseEvent, studentId: string, skill: any) => {
    e.preventDefault();
    e.stopPropagation();
    if (!currentUser || currentUser.id === studentId) return;

    const skillId = typeof skill === 'string' ? skill : skill.id;
    const key = `${studentId}-${skillId}`;

    const isAlready = endorsedSkillKeys.has(key);
    setEndorsedSkillKeys((prev) => {
      const next = new Set(prev);
      if (isAlready) next.delete(key);
      else next.add(key);
      return next;
    });

    if (typeof skill === 'object' && skill.id) {
      await api.users.endorseSkill(studentId, skill.id).catch(() => {});
    }
  };

  const hasActiveFilters =
    searchInput !== '' ||
    selectedMajor !== 'All Majors' ||
    selectedUniversity !== 'All Campuses' ||
    selectedSkill !== null ||
    availableOnly;

  const resetFilters = () => {
    setSearchInput('');
    setDebouncedSearch('');
    setSelectedMajor('All Majors');
    setSelectedUniversity('All Campuses');
    setSelectedSkill(null);
    setAvailableOnly(false);
    setPage(1);
  };

  return {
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
  };
}
