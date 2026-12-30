// Shared squad helpers: search sanitizer, leader checks, and summary normalizer.

import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../utils/http.js';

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

/** Accepts camelCase and the snake_case names sent by the web client, and rejects unusable values. */
export function normalizeTeamInput(body = {}) {
  const input = { ...body };
  if (input.maxMembers === undefined) input.maxMembers = input.max_members;
  if (input.isOpen === undefined && input.is_private !== undefined) input.isOpen = !input.is_private;
  if (input.requiredSkills === undefined) input.requiredSkills = input.required_skills;
  if (input.maxMembers !== undefined) {
    const n = Number(input.maxMembers);
    if (!Number.isInteger(n) || n < 2 || n > 100) throw new HttpError(400, 'Team size must be between 2 and 100.');
    input.maxMembers = n;
  }
  if (input.name !== undefined) input.name = String(input.name).trim().slice(0, 255);
  for (const key of ['requiredSkills', 'tags']) {
    if (input[key] !== undefined) input[key] = Array.isArray(input[key]) ? input[key].map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 30) : [];
  }
  if (typeof input.rules === 'string') {
    try { input.rules = JSON.parse(input.rules); } catch { throw new HttpError(400, 'Invalid team rules.'); }
  }
  return input;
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
