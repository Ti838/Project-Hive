// Shared public platform stats computation, short-TTL caching, and live invalidation.

import { supabaseAdmin } from '../config/supabase.js';
import { cacheService } from './cache.service.js';
import { ADMIN_ROOM, getActiveUsers, getIo } from './socket.service.js';

const PUBLIC_STATS_CACHE_KEY = 'stats:public';
const PUBLIC_STATS_TTL_SECONDS = 15;

export async function computePublicStats() {
  const [
    { count: users },
    { count: teams },
    { count: projects },
    { data: uniData },
  ] = await Promise.all([
    supabaseAdmin.from('users').select('*', { count: 'exact', head: true }),
    supabaseAdmin.from('teams').select('*', { count: 'exact', head: true }),
    supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }).is('deleted_at', null).eq('visibility', 'public').neq('status', 'idea'),
    supabaseAdmin
      .from('users')
      .select('university')
      .not('university', 'is', null)
      .neq('university', ''),
  ]);

  const universities = new Set(
    (uniData || []).map((u) => u.university?.trim().toLowerCase()).filter(Boolean)
  ).size;

  return {
    ok: true,
    users: users || 0,
    teams: teams || 0,
    projects: projects || 0,
    universities: universities || 0,
    activeSockets: getActiveUsers().length,
  };
}

export async function getCachedPublicStats() {
  return await cacheService.remember(
    PUBLIC_STATS_CACHE_KEY,
    PUBLIC_STATS_TTL_SECONDS,
    computePublicStats
  );
}

export async function invalidatePublicStats({ section, notifyAdmin = false } = {}) {
  try {
    await cacheService.del(PUBLIC_STATS_CACHE_KEY);
  } catch {
    /* non-fatal cache eviction */
  }

  const io = getIo();
  if (!io) return;

  io.emit('stats:invalidate', { section: section || 'all', timestamp: new Date().toISOString() });
  if (notifyAdmin && section) {
    io.to(ADMIN_ROOM).emit('admin:reload', { section });
  }
}
