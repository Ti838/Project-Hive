// People discovery controller: directory filters, peer recommendations, and global search.

import { supabaseAdmin } from '../config/supabase.js';
import { getFlags } from './admin.shared.js';
import { computeRelationshipState, getMutualFriends } from './friends.controller.js';
import { sanitizeSearch, toClient } from './users.shared.js';

function extractSkillName(skill) {
  if (typeof skill === 'string') return skill;
  if (skill && typeof skill === 'object' && skill.name) return String(skill.name);
  return '';
}

export async function listUsers(req, res, next) {
  try {
    const {
      limit = 20,
      skip = 0,
      page,
      search,
      q: queryQ,
      query: queryTerm,
      university,
      major,
      skill,
      status,
      yearOfStudy,
      year_of_study,
    } = req.query;

    const requesterId = req.user?.id || null;
    const pageNum = Math.max(1, parseInt(page) || Math.floor(parseInt(skip) / parseInt(limit)) + 1 || 1);
    const limitNum = Math.max(1, Math.min(100, parseInt(limit) || 20));
    const offset = (pageNum - 1) * limitNum;

    let q = supabaseAdmin
      .from('users')
      .select(`
        id, first_name, last_name, email, avatar, banner_image, avatar_color, bio,
        university, major, year_of_study, status, hours_per_week, github, linkedin,
        portfolio, role, is_verified, is_public, completion_percentage, online_status,
        last_seen, created_at,
        skills
      `, { count: 'exact' })
      .eq('is_banned', false)
      .or('role.is.null,and(role.neq.admin,role.neq.super_admin)');

    if (getFlags().emailVerification) {
      q = q.eq('is_verified', true);
    }

    if (requesterId) {
      q = q.neq('id', requesterId);
    }

    const searchTerm = search || queryQ || queryTerm;
    const s = sanitizeSearch(searchTerm);
    if (s) {
      q = q.or(`first_name.ilike.%${s}%,last_name.ilike.%${s}%,university.ilike.%${s}%,major.ilike.%${s}%,bio.ilike.%${s}%`);
    }

    if (university && university !== 'all') {
      const u = sanitizeSearch(university);
      if (u) q = q.ilike('university', `%${u}%`);
    }

    if (major && major !== 'all') {
      const m = sanitizeSearch(major);
      if (m) q = q.ilike('major', `%${m}%`);
    }

    if (status && status !== 'all') {
      q = q.eq('status', status);
    }

    const y = yearOfStudy || year_of_study;
    if (y && !isNaN(parseInt(y))) {
      q = q.eq('year_of_study', parseInt(y));
    }

    const skillNeedle = (skill && skill !== 'all') ? sanitizeSearch(skill).toLowerCase() : '';
    let users = [];
    let totalCount = 0;

    if (skillNeedle) {
      const { data: candidates, error } = await q
        .order('online_status', { ascending: false })
        .order('last_seen', { ascending: false });

      if (error) throw error;

      const matched = (candidates || []).filter((u) => (
        Array.isArray(u.skills)
        && u.skills.some((item) => extractSkillName(item).toLowerCase().includes(skillNeedle))
      ));
      totalCount = matched.length;
      users = matched.slice(offset, offset + limitNum);
    } else {
      const { data, error, count } = await q
        .order('online_status', { ascending: false })
        .order('last_seen', { ascending: false })
        .range(offset, offset + limitNum - 1);

      if (error) throw error;
      users = data || [];
      totalCount = count || 0;
    }

    const hydratedUsers = await Promise.all(users.map(async (u) => {
      const clientUser = toClient(u);
      let friendshipStatus = 'none';
      let mutualCount = 0;
      let mutualFriends = [];

      if (requesterId && requesterId !== u.id) {
        const [rel, mutual] = await Promise.all([
          computeRelationshipState(requesterId, u.id).catch(() => 'NOT_FRIEND'),
          getMutualFriends(requesterId, u.id, 3).catch(() => ({ mutualCount: 0, mutualFriends: [] })),
        ]);
        friendshipStatus = rel;
        mutualCount = mutual?.mutualCount || 0;
        mutualFriends = mutual?.mutualFriends || [];
      }

      return {
        ...clientUser,
        friendshipStatus,
        mutualCount,
        mutualFriends,
        skills: u.skills || [],
      };
    }));

    const totalPages = Math.ceil(totalCount / limitNum);

    res.json({
      users: hydratedUsers,
      total: totalCount,
      page: pageNum,
      limit: limitNum,
      pages: totalPages,
      pagination: {
        total: totalCount,
        skip: offset,
        limit: limitNum,
        page: pageNum,
        hasMore: offset + limitNum < totalCount,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendedUsers(req, res, next) {
  try {
    const requesterId = req.user.id;

    const { data: me, error: meErr } = await supabaseAdmin
      .from('users')
      .select('id, university, major, skills')
      .eq('id', requesterId)
      .single();

    if (meErr || !me) return res.status(404).json({ error: 'User not found' });

    const mySkills = (me.skills || []).map((s) => extractSkillName(s).toLowerCase()).filter(Boolean);

    let q = supabaseAdmin
      .from('users')
      .select(`
        id, first_name, last_name, email, avatar, banner_image, avatar_color, bio,
        university, major, year_of_study, status, hours_per_week, github, linkedin,
        portfolio, role, is_verified, is_public, completion_percentage, online_status,
        last_seen, created_at,
        skills
      `)
      .eq('is_banned', false)
      .or('role.is.null,and(role.neq.admin,role.neq.super_admin)')
      .neq('id', requesterId)
      .limit(40);

    if (getFlags().emailVerification) {
      q = q.eq('is_verified', true);
    }

    if (me.university) {
      q = q.or(`university.eq.${me.university},major.eq.${me.major || ''}`);
    }

    const { data: candidates } = await q
      .order('online_status', { ascending: false })
      .order('last_seen', { ascending: false });

    const recommended = [];

    for (const c of candidates || []) {
      if (recommended.length >= 6) break;

      const rel = await computeRelationshipState(requesterId, c.id).catch(() => 'NOT_FRIEND');
      if (rel === 'NOT_FRIEND') {
        const mutual = await getMutualFriends(requesterId, c.id, 3).catch(() => ({ mutualCount: 0, mutualFriends: [] }));

        let reason = 'Active Student';
        const candidateSkills = (c.skills || []).map((s) => extractSkillName(s).toLowerCase()).filter(Boolean);
        const sharedSkill = mySkills.find((sk) => candidateSkills.includes(sk));

        if (me.university && c.university && me.university.toLowerCase() === c.university.toLowerCase()) {
          reason = `Same Campus: ${c.university}`;
        } else if (me.major && c.major && me.major.toLowerCase() === c.major.toLowerCase()) {
          reason = `Also studies ${c.major}`;
        } else if (sharedSkill) {
          reason = `Shared Skill: ${sharedSkill}`;
        } else if (mutual.mutualCount > 0) {
          reason = `${mutual.mutualCount} mutual connection${mutual.mutualCount === 1 ? '' : 's'}`;
        }

        recommended.push({
          ...toClient(c),
          friendshipStatus: rel,
          mutualCount: mutual.mutualCount,
          mutualFriends: mutual.mutualFriends,
          skills: c.skills || [],
          reason,
        });
      }
    }

    res.json({ users: recommended });
  } catch (err) {
    next(err);
  }
}

export async function searchUsers(req, res, next) {
  return listUsers(req, res, next);
}

export async function globalSearch(req, res, next) {
  try {
    const { q } = req.query;
    if (!q || !q.trim()) {
      return res.json({ users: [], teams: [], projects: [], posts: [] });
    }
    const queryStr = q.trim();

    const [usersRes, teamsRes, projectsRes, postsRes] = await Promise.all([
      supabaseAdmin.from('users')
        .select('id, first_name, last_name, avatar, avatar_color, university')
        .eq('is_public', true)
        .eq('is_banned', false)
        .or(`first_name.ilike.%${sanitizeSearch(queryStr)}%,last_name.ilike.%${sanitizeSearch(queryStr)}%,university.ilike.%${sanitizeSearch(queryStr)}%`)
        .limit(5).then(r => r, () => ({ data: [] })),
      supabaseAdmin.from('teams')
        .select('id, name, category, description')
        .or(`name.ilike.%${sanitizeSearch(queryStr)}%,category.ilike.%${sanitizeSearch(queryStr)}%,description.ilike.%${sanitizeSearch(queryStr)}%`)
        .limit(5).then(r => r, () => ({ data: [] })),
      supabaseAdmin.from('projects')
        .select('id, title, category, description')
        .or(`title.ilike.%${sanitizeSearch(queryStr)}%,category.ilike.%${sanitizeSearch(queryStr)}%,description.ilike.%${sanitizeSearch(queryStr)}%`)
        .limit(5).then(r => r, () => ({ data: [] })),
      supabaseAdmin.from('posts')
        .select('id, content, post_type')
        .ilike('content', `%${sanitizeSearch(queryStr)}%`)
        .limit(5).then(r => r, () => ({ data: [] })),
    ]);

    res.json({
      users: (usersRes.data || []).map(u => ({
        id: u.id,
        title: `${u.first_name || ''} ${u.last_name || ''}`.trim(),
        subtitle: u.university || 'Student',
        avatar: u.avatar,
        avatarColor: u.avatar_color,
        type: 'user',
      })),
      teams: (teamsRes.data || []).map(t => ({
        id: t.id,
        title: t.name,
        subtitle: t.category || 'Team',
        type: 'team',
      })),
      projects: (projectsRes.data || []).map(p => ({
        id: p.id,
        title: p.title,
        subtitle: p.category || 'Project',
        type: 'project',
      })),
      posts: (postsRes.data || []).map(po => ({
        id: po.id,
        title: po.content ? (po.content.substring(0, 50) + '...') : 'Post',
        subtitle: po.post_type || 'General',
        type: 'post',
      })),
    });
  } catch (err) {
    console.error('[ProjectHive] Global search error:', err);
    next(err);
  }
}
