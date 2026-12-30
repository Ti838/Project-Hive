// Decides who may read, write or listen to a chat room. Used by both REST and Socket.IO.
//   <uuid>_<uuid>     direct messages between exactly those two users
//   <team uuid>       team chat (team:<uuid> is accepted as an alias)
//   project:<uuid>    project chat

import { supabaseAdmin } from '../config/supabase.js';
import { isUuid, unwrap } from '../utils/http.js';

export function parseRoom(raw) {
  if (typeof raw !== 'string') return null;
  if (raw.startsWith('project:')) {
    const id = raw.slice(8);
    return isUuid(id) ? { kind: 'project', id, roomId: raw } : null;
  }
  const teamId = raw.startsWith('team:') ? raw.slice(5) : raw;
  if (isUuid(teamId)) return { kind: 'team', id: teamId, roomId: teamId };
  const pair = raw.split('_');
  if (pair.length === 2 && pair.every(isUuid) && pair[0] !== pair[1]) {
    return { kind: 'dm', users: pair, roomId: [...pair].sort().join('_') };
  }
  return null;
}

/** Returns the parsed room when the user may access it, otherwise null. */
export async function authorizeRoom(userId, raw) {
  const room = parseRoom(raw);
  if (!room || !isUuid(userId)) return null;
  if (room.kind === 'dm') {
    return room.users.includes(userId) ? { ...room, otherId: room.users.find((u) => u !== userId) } : null;
  }
  const [table, column] = room.kind === 'team' ? ['team_members', 'team_id'] : ['project_members', 'project_id'];
  const member = unwrap(await supabaseAdmin.from(table).select('user_id').eq(column, room.id).eq('user_id', userId).maybeSingle());
  return member ? room : null;
}

export async function isBlockedBetween(a, b) {
  const rows = unwrap(await supabaseAdmin.from('blocks').select('id')
    .or(`and(blocker_id.eq.${a},blocked_id.eq.${b}),and(blocker_id.eq.${b},blocked_id.eq.${a})`).limit(1));
  return rows.length > 0;
}
