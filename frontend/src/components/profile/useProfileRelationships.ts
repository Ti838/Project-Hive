import { useState, type Dispatch, type SetStateAction } from 'react';
import { api } from '@/lib/api';
import { displayName } from '@/lib/utils';
import type { User, RelationshipState } from '@/types';

interface UseProfileRelationshipsOptions {
  profileUser: User | null;
  setProfileUser: Dispatch<SetStateAction<User | null>>;
  showToast: (message: string) => void;
}

export function useProfileRelationships({
  profileUser,
  setProfileUser,
  showToast,
}: UseProfileRelationshipsOptions) {
  const [relState, setRelState] = useState<RelationshipState>('none');
  const [isHoveringSent, setIsHoveringSent] = useState(false);
  const [showFriendMenu, setShowFriendMenu] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  const handleSendFriendRequest = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setRelState('REQUEST_SENT');
    try {
      const res = await api.friends.sendRequest(profileUser.id);
      if (res.ok) {
        showToast('Friend request sent!');
      } else {
        setRelState('NOT_FRIEND');
        showToast(res.error || 'Could not send friend request');
      }
    } catch {
      setRelState('NOT_FRIEND');
      showToast('Network error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelRequest = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setRelState('NOT_FRIEND');
    try {
      const res = await api.friends.cancelRequest(profileUser.id);
      if (res.ok) {
        showToast('Friend request cancelled');
      } else {
        setRelState('REQUEST_SENT');
        showToast(res.error || 'Failed to cancel request');
      }
    } catch {
      setRelState('REQUEST_SENT');
      showToast('Network error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAcceptRequest = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setRelState('FRIEND');
    try {
      const res = await api.friends.acceptRequest(profileUser.id);
      if (res.ok) {
        setProfileUser((current) => current
          ? { ...current, friendCount: (current.friendCount || 0) + 1 }
          : current);
        showToast(`You and ${displayName(profileUser)} are now friends!`);
      } else {
        setRelState('REQUEST_RECEIVED');
        showToast(res.error || 'Failed to accept request');
      }
    } catch {
      setRelState('REQUEST_RECEIVED');
      showToast('Network error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRejectRequest = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setRelState('NOT_FRIEND');
    try {
      const res = await api.friends.rejectRequest(profileUser.id);
      if (res.ok) {
        showToast('Request declined');
      } else {
        setRelState('REQUEST_RECEIVED');
      }
    } catch {
      setRelState('REQUEST_RECEIVED');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnfriend = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setShowFriendMenu(false);
    setRelState('NOT_FRIEND');
    try {
      const res = await api.friends.unfriend(profileUser.id);
      if (res.ok) {
        setProfileUser((current) => current
          ? { ...current, friendCount: Math.max(0, (current.friendCount || 0) - 1) }
          : current);
        showToast('Removed from friends');
      } else {
        setRelState('FRIEND');
        showToast(res.error || 'Failed to unfriend');
      }
    } catch {
      setRelState('FRIEND');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnblock = async () => {
    if (!profileUser?.id || actionLoading) return;
    setActionLoading(true);
    setRelState('NOT_FRIEND');
    try {
      await api.friends.unblock(profileUser.id);
      showToast('User unblocked');
    } catch {
      setRelState('BLOCKED');
    } finally {
      setActionLoading(false);
    }
  };

  return {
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
  };
}
