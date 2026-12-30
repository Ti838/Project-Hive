// Teams CRUD & search controller: create, list, detail, update, delete, and memberships.

import { supabaseAdmin } from '../config/supabase.js';
import { invalidatePublicStats } from '../services/stats.service.js';
import {
  cleanDescription,
  isTeamLeader,
  normalizeTeamInput,
  normalizeTeamSummary,
  sanitizeSearch,
} from './teams.shared.js';

export async function createTeam(req, res, next) {
  try {
    const userId = req.user.id;
    const {
      name, description, maxMembers, category, tags, isOpen, avatarUrl, avatar_url, bannerUrl, banner_url, type, rules, requiredSkills,
    } = normalizeTeamInput(req.body);
    if (!name) return res.status(400).json({ error: 'Team name is required.' });

    const determinedType = type || (category?.startsWith('community:') ? 'community' : 'team');

    const { data: team, error } = await supabaseAdmin
      .from('teams')
      .insert({
        name,
        description: cleanDescription(description) || '',
        max_size: maxMembers || 5,
        category: category || '',
        tags: tags || [],
        leader_id: userId,
        is_open: isOpen !== undefined ? isOpen : true,
        avatar_url: avatarUrl || avatar_url || null,
        banner_url: bannerUrl || banner_url || null,
        type: determinedType,
        rules: rules || {},
        required_skills: requiredSkills || [],
      })
      .select()
      .single();

    if (error) throw error;

    const { error: memberError } = await supabaseAdmin.from('team_members').insert({ team_id: team.id, user_id: userId, role: 'leader' });
    if (memberError) {
      await supabaseAdmin.from('teams').delete().eq('id', team.id);
      throw memberError;
    }

    const { data: u } = await supabaseAdmin.from('users').select('teams_created').eq('id', userId).single();
    await supabaseAdmin.from('users').update({ teams_created: (u?.teams_created || 0) + 1 }).eq('id', userId);

    await invalidatePublicStats({ section: 'teams', notifyAdmin: true });

    res.status(201).json({ message: 'Team created successfully', team });
  } catch (err) {
    console.error('[ProjectHive] Create team error:', err);
    next(err);
  }
}

export async function getTeams(req, res, next) {
  try {
    const { skip = 0, limit = 20, page, search, category, type = 'all', isOpen } = req.query;
    const currentUserId = req.user?.id;
    const limitNum = Math.min(100, Math.max(1, parseInt(limit) || 20));
    const offset = page ? (Math.max(1, parseInt(page)) - 1) * limitNum : Math.max(0, parseInt(skip) || 0);

    let q = supabaseAdmin
      .from('teams')
      .select(`
        *,
        leader:leader_id(id, first_name, last_name, avatar, avatar_color),
        team_members(user_id, role, users(id, first_name, last_name, avatar, avatar_color))
      `, { count: 'exact' });

    if (isOpen !== undefined && isOpen !== 'all' && isOpen !== '') {
      const openBool = isOpen === 'true' || isOpen === true;
      q = q.eq('is_open', openBool);
    } else if (isOpen === undefined) {
      q = q.eq('is_open', true);
    }

    if (type === 'community') {
      q = q.or('type.eq.community,category.ilike.community:%');
    } else if (type === 'team') {
      q = q.neq('type', 'community').not('category', 'like', 'community:%');
    }

    if (search) {
      const s = sanitizeSearch(search);
      if (s) {
        q = q.or(`name.ilike.%${s}%,description.ilike.%${s}%`);
      }
    }

    if (category) {
      q = q.eq('category', category);
    }

    q = q.range(offset, offset + limitNum - 1).order('created_at', { ascending: false });

    const { data: teams, error, count } = await q;
    if (error) throw error;

    let pendingTeamIds = new Set();
    if (currentUserId && teams && teams.length > 0) {
      const teamIds = teams.map(t => t.id);
      const { data: pendingReqs } = await supabaseAdmin
        .from('join_requests')
        .select('team_id')
        .eq('user_id', currentUserId)
        .eq('status', 'pending')
        .in('team_id', teamIds);

      if (pendingReqs) {
        pendingTeamIds = new Set(pendingReqs.map(r => r.team_id));
      }
    }

    const normalized = (teams || []).map(t => normalizeTeamSummary(t, currentUserId, pendingTeamIds));

    res.json({
      teams: normalized,
      pagination: {
        total: count || 0,
        skip: offset,
        limit: limitNum,
        page: page ? parseInt(page) : Math.floor(offset / limitNum) + 1,
        pages: Math.ceil((count || 0) / limitNum),
        hasMore: offset + limitNum < (count || 0),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getTeamDetail(req, res, next) {
  try {
    const { id } = req.params;
    const currentUserId = req.user?.id;

    const { data: team, error } = await supabaseAdmin
      .from('teams')
      .select(`
        *,
        leader:leader_id(id, first_name, last_name, avatar, avatar_color, university),
        team_members(user_id, role, joined_at, users(id, first_name, last_name, avatar, avatar_color, skills))
      `)
      .eq('id', id)
      .single();

    if (error || !team) return res.status(404).json({ error: 'Team not found' });

    const pendingTeamIds = new Set();
    if (currentUserId) {
      const { data: jr } = await supabaseAdmin
        .from('join_requests')
        .select('id')
        .eq('team_id', id)
        .eq('user_id', currentUserId)
        .eq('status', 'pending')
        .maybeSingle();
      if (jr) pendingTeamIds.add(team.id);
    }

    const summary = normalizeTeamSummary(team, currentUserId, pendingTeamIds);
    delete summary.max_members;
    res.json(summary);
  } catch (err) {
    next(err);
  }
}

export async function updateTeam(req, res, next) {
  try {
    const { id } = req.params;
    const userId = req.user.id;

    if (!(await isTeamLeader(id, userId))) {
      return res.status(403).json({ error: 'Only team leader can update' });
    }

    const {
      name, description, maxMembers, category, tags, isOpen, avatarUrl, avatar_url, bannerUrl, banner_url, type, rules, requiredSkills,
    } = normalizeTeamInput(req.body);

    const updates = {};
    if (requiredSkills !== undefined) updates.required_skills = requiredSkills;
    if (name !== undefined) updates.name = name;
    if (description !== undefined) updates.description = cleanDescription(description);
    if (maxMembers !== undefined) updates.max_size = maxMembers;
    if (category !== undefined) updates.category = category;
    if (tags !== undefined) updates.tags = tags;
    if (isOpen !== undefined) updates.is_open = isOpen;
    if (avatarUrl !== undefined || avatar_url !== undefined) updates.avatar_url = avatarUrl || avatar_url;
    if (bannerUrl !== undefined || banner_url !== undefined) updates.banner_url = bannerUrl || banner_url;
    if (type !== undefined) updates.type = type;
    if (rules !== undefined) updates.rules = rules;

    const { data: team, error } = await supabaseAdmin.from('teams').update(updates).eq('id', id).select().single();
    if (error) throw error;
    res.json({ message: 'Team updated successfully', team });
  } catch (err) {
    next(err);
  }
}

export async function getMyTeams(req, res, next) {
  try {
    const userId = req.user.id;
    const { data: memberships, error } = await supabaseAdmin
      .from('team_members')
      .select(`
        role, joined_at,
        team:teams(
          *,
          leader:leader_id(id, first_name, last_name, avatar, avatar_color),
          team_members(user_id, role, users(id, first_name, last_name, avatar, avatar_color))
        )
      `)
      .eq('user_id', userId)
      .order('joined_at', { ascending: false });

    if (error) throw error;
    const teams = (memberships || [])
      .filter(m => m.team)
      .map(m => ({
        ...normalizeTeamSummary(m.team, userId),
        myRole: m.role,
        joinedAt: m.joined_at,
        isMember: true,
        is_member: true,
        isLeader: m.role === 'leader' || m.team.leader_id === userId,
        is_leader: m.role === 'leader' || m.team.leader_id === userId,
        hasPendingRequest: false,
        has_pending_request: false,
      }));
    res.json({ teams, total: teams.length });
  } catch (err) {
    next(err);
  }
}

export async function deleteTeam(req, res, next) {
  try {
    const userId = req.user.id;
    const { id: teamId } = req.params;

    if (!(await isTeamLeader(teamId, userId))) {
      return res.status(403).json({ error: 'Only team leader can delete the team' });
    }

    const { error } = await supabaseAdmin.from('teams').delete().eq('id', teamId);
    if (error) throw error;
    await invalidatePublicStats({ section: 'teams', notifyAdmin: true });
    res.json({ ok: true, message: 'Team deleted successfully' });
  } catch (err) {
    next(err);
  }
}
