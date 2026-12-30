// Global search across public people, projects, universities, teams and discussions.
// Every section applies the same privacy rule as the page it links to.

import { supabaseAdmin } from '../config/supabase.js';
import { LISTED_STATUSES } from '../authz/projects.js';
import { normalizeName } from '../services/universityImport.service.js';
import { h, paging, searchTerm } from '../utils/http.js';

const TYPES = ['projects', 'people', 'universities', 'teams', 'discussions', 'skills'];

/** Exact and prefix matches outrank matches in the middle of a title. */
function rank(rows, term, text) {
  const t = term.toLowerCase();
  const score = (row) => {
    const s = text(row).toLowerCase();
    if (s === t) return 0;
    if (s.startsWith(t)) return 1;
    return s.includes(` ${t}`) ? 2 : 3;
  };
  return [...rows].sort((a, b) => score(a) - score(b));
}

const SEARCHES = {
  projects: (term, user) => {
    const q = supabaseAdmin.from('projects').select('id, title, summary, category, status, likes', { count: 'exact' }).is('deleted_at', null).in('status', LISTED_STATUSES)
      .or(`title.ilike.%${term}%,summary.ilike.%${term}%,category.ilike.%${term}%`).order('likes', { ascending: false });
    return user?.universityId ? q.or(`visibility.eq.public,and(visibility.eq.university,university_id.eq.${user.universityId})`) : q.eq('visibility', 'public');
  },
  people: (term) => {
    const [first, ...rest] = term.split(' ');
    const q = supabaseAdmin.from('users').select('id, first_name, last_name, avatar, avatar_color, university, major', { count: 'exact' })
      .eq('is_public', true).eq('is_banned', false).in('role', ['user', 'mentor', 'university_admin']).order('last_seen', { ascending: false, nullsFirst: false });
    return rest.length
      ? q.ilike('first_name', `%${first}%`).ilike('last_name', `%${rest.join(' ')}%`)
      : q.or(`first_name.ilike.%${term}%,last_name.ilike.%${term}%,university.ilike.%${term}%,major.ilike.%${term}%`);
  },
  universities: (term) => supabaseAdmin.from('universities').select('id, name, country, city', { count: 'exact' }).eq('status', 'active')
    .or(`normalized_name.ilike.%${normalizeName(term) || term}%,short_name.ilike.%${term}%,city.ilike.%${term}%`).order('name'),
  teams: (term) => supabaseAdmin.from('teams').select('id, name, category, description', { count: 'exact' }).eq('is_open', true)
    .or(`name.ilike.%${term}%,category.ilike.%${term}%`).order('created_at', { ascending: false }),
  discussions: (term) => supabaseAdmin.from('posts').select('id, content, created_at, author:users!posts_author_id_fkey(id, first_name, last_name)', { count: 'exact' })
    .ilike('content', `%${term}%`).order('created_at', { ascending: false }),
  skills: (term) => supabaseAdmin.from('skills').select('id, name, category', { count: 'exact' }).ilike('name', `%${term}%`).order('name'),
};
const PRESENT = {
  projects: (r) => ({ id: r.id, title: r.title, subtitle: r.summary || r.category || 'Project', href: `/projects/${r.id}` }),
  people: (r) => ({ id: r.id, title: `${r.first_name} ${r.last_name}`.trim(), subtitle: [r.major, r.university].filter(Boolean).join(', ') || 'Student', href: `/portfolio/${r.id}`, avatar: r.avatar, avatarColor: r.avatar_color }),
  universities: (r) => ({ id: r.id, title: r.name, subtitle: [r.city, r.country].filter(Boolean).join(', '), href: `/universities/${r.id}` }),
  teams: (r) => ({ id: r.id, title: r.name, subtitle: r.category || 'Team', href: `/teams/${r.id}` }),
  discussions: (r) => ({ id: r.id, title: r.content.slice(0, 80), subtitle: r.author ? `${r.author.first_name} ${r.author.last_name}` : 'Post', href: `/feed?post=${r.id}` }),
  skills: (r) => ({ id: r.id, title: r.name, subtitle: 'Find people with this skill', href: `/people?skill=${encodeURIComponent(r.name)}` }),
};

export const search = h(async (req, res) => {
  const term = searchTerm(req.query.q);
  const only = TYPES.includes(req.query.type) ? [req.query.type] : TYPES;
  const { limit, skip, to } = paging(req.query, { fallback: only.length === 1 ? 20 : 5, max: 50 });
  if (term.length < 2) return res.json({ query: term, results: Object.fromEntries(only.map((t) => [t, { items: [], total: 0 }])), total: 0 });
  const results = await Promise.all(only.map(async (type) => {
    const { data, error, count } = await SEARCHES[type](term, req.user).range(skip, to);
    if (error) throw error;
    return [type, { items: rank(data.map(PRESENT[type]), term, (r) => r.title), total: count || 0, hasMore: skip + limit < (count || 0) }];
  }));
  return res.json({ query: term, results: Object.fromEntries(results), total: results.reduce((n, [, r]) => n + r.total, 0) });
});
