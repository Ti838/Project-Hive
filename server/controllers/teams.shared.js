// Shared squad helpers: search sanitizer, leader checks, and summary normalizer.

import { supabaseAdmin } from '../config/supabase.js';

export function sanitizeSearch(input) {
  if (!input || typeof input !== 'string') return '';
  return input
    .replace(/[%_(),.;'"\\=<>!#|&\-[\]{}^~`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .substring(0, 100);
}

export function cleanDescription(desc) {
  if (!desc || typeof desc !== 'string') return desc || '';
  const trimmed = desc.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === 'object' && parsed !== null) {
        return parsed.text || parsed.description || parsed.content || parsed.bio || trimmed;
      }
    } catch {
      // Return raw if not JSON
    }
  }
  return desc;
}

export function normalizeTeamSummary(team, currentUserId = null, pendingTeamIds = new Set()) {
  const memberCount = (team.team_members || []).length;
  const maxSize = team.max_size || team.max_members || 5;
  const openRoles = Math.max(0, maxSize - memberCount);

  const isLeader = Boolean(
    currentUserId && (
      team.leader_id === currentUserId ||
      team.team_members?.some(m => m.user_id === currentUserId && m.role === 'leader')
    )
  );
  const isMember = Boolean(
    currentUserId && (
      isLeader ||
      team.team_members?.some(m => m.user_id === currentUserId)
    )
  );
  const hasPendingRequest = Boolean(currentUserId && pendingTeamIds.has(team.id));

  return {
    ...team,
    description: cleanDescription(team.description),
    max_members: maxSize,
    member_count: memberCount,
    open_roles: openRoles,
    isMember,
    is_member: isMember,
    isLeader,
    is_leader: isLeader,
    hasPendingRequest,
    has_pending_request: hasPendingRequest,
  };
}

export async function isTeamLeader(teamId, userId) {
  const { data: mem } = await supabaseAdmin
    .from('team_members')
    .select('role')
    .eq('team_id', teamId)
    .eq('user_id', userId)
    .single();
  return Boolean(mem && mem.role === 'leader');
}
