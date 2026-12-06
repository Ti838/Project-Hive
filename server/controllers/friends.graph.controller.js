// Friend social graph queries: relationship status, friend/request lists, and mutual friends.

import { supabaseAdmin } from '../config/supabase.js';

export async function computeRelationshipState(userId, targetId) {
  if (userId === targetId) return 'SELF';

  try {
    const { data: block } = await supabaseAdmin
      .from('blocks')
      .select('blocker_id, blocked_id')
      .or(`and(blocker_id.eq.${userId},blocked_id.eq.${targetId}),and(blocker_id.eq.${targetId},blocked_id.eq.${userId})`)
      .maybeSingle();

    if (block) {
      return block.blocker_id === userId ? 'BLOCKED' : 'BLOCKED_BY_OTHER';
    }
  } catch {
    // Graceful fallback if table is not yet created
  }

  const { data: friend } = await supabaseAdmin
    .from('friends')
    .select('id')
    .eq('user_id', userId)
    .eq('friend_id', targetId)
    .maybeSingle();

  if (friend) return 'FRIEND';

  const { data: request } = await supabaseAdmin
    .from('friend_requests')
    .select('from_user_id, to_user_id, status')
    .or(`and(from_user_id.eq.${userId},to_user_id.eq.${targetId}),and(from_user_id.eq.${targetId},to_user_id.eq.${userId})`)
    .eq('status', 'pending')
    .maybeSingle();

  if (request) {
    return request.from_user_id === userId ? 'REQUEST_SENT' : 'REQUEST_RECEIVED';
  }

  try {
    const { data: follow } = await supabaseAdmin
      .from('follows')
      .select('follower_id, following_id')
      .or(`and(follower_id.eq.${userId},following_id.eq.${targetId}),and(follower_id.eq.${targetId},following_id.eq.${userId})`)
      .limit(2);

    if (follow && follow.length > 0) {
      const isFollowing = follow.some(f => f.follower_id === userId && f.following_id === targetId);
      const isFollower = follow.some(f => f.follower_id === targetId && f.following_id === userId);
      if (isFollowing) return 'FOLLOWING';
      if (isFollower) return 'FOLLOWER';
    }
  } catch {
    // Graceful fallback if table is not yet created
  }

  return 'NOT_FRIEND';
}

export async function getRelationshipStatus(req, res, next) {
  try {
    const userId = req.user.id;
    const targetId = req.params.userId;
    const status = await computeRelationshipState(userId, targetId);
    res.json({ relationship: status });
  } catch (err) {
    next(err);
  }
}

export async function getRecommendedFriends(req, res, next) {
  try {
    const myId = req.user.id;

    const [friendsRows, blockedRows] = await Promise.all([
      supabaseAdmin.from('friends').select('friend_id').eq('user_id', myId).then(r => r, () => ({ data: [] })),
      supabaseAdmin.from('blocks').select('blocked_id').eq('blocker_id', myId).then(r => r, () => ({ data: [] })),
    ]);

    const excludeIds = new Set([myId]);
    (friendsRows.data || []).forEach(r => excludeIds.add(r.friend_id));
    (blockedRows.data || []).forEach(r => excludeIds.add(r.blocked_id));

    const { data: pendingRequests } = await supabaseAdmin
      .from('friend_requests')
      .select('from_user_id, to_user_id')
      .or(`from_user_id.eq.${myId},to_user_id.eq.${myId}`)
      .eq('status', 'pending');

    (pendingRequests || []).forEach(r => {
      excludeIds.add(r.from_user_id);
      excludeIds.add(r.to_user_id);
    });

    const myFriendIds = (friendsRows.data || []).map(r => r.friend_id);

    if (myFriendIds.length === 0) {
      const { data: me } = await supabaseAdmin.from('users').select('university').eq('id', myId).single();
      const university = me?.university;

      let q = supabaseAdmin.from('users')
        .select('id, first_name, last_name, avatar, avatar_color, university, major, online_status, last_seen')
        .neq('id', myId);

      if (university) q = q.eq('university', university);

      const { data: recs } = await q.limit(15);
      const filteredRecs = (recs || []).filter(u => !excludeIds.has(u.id));

      return res.json({
        recommendations: filteredRecs.map(u => ({
          id: u.id,
          firstName: u.first_name,
          lastName: u.last_name,
          avatar: u.avatar,
          avatarColor: u.avatar_color,
          university: u.university,
          major: u.major,
          mutualCount: 0,
          mutualFriends: [],
        })),
      });
    }

    const { data: fofRows } = await supabaseAdmin
      .from('friends')
      .select('user_id, friend_id, friend:friend_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .in('user_id', myFriendIds)
      .neq('friend_id', myId);

    const fofMap = new Map();
    (fofRows || []).forEach(row => {
      const fofId = row.friend_id;
      if (excludeIds.has(fofId)) return;
      if (!row.friend) return;

      if (!fofMap.has(fofId)) {
        fofMap.set(fofId, {
          user: row.friend,
          mutualFriendIds: new Set(),
        });
      }
      fofMap.get(fofId).mutualFriendIds.add(row.user_id);
    });

    const recommendations = [];
    fofMap.forEach((val) => {
      recommendations.push({
        id: val.user.id,
        firstName: val.user.first_name,
        lastName: val.user.last_name,
        avatar: val.user.avatar,
        avatarColor: val.user.avatar_color,
        university: val.user.university,
        major: val.user.major,
        mutualCount: val.mutualFriendIds.size,
      });
    });

    recommendations.sort((a, b) => b.mutualCount - a.mutualCount);
    res.json({ recommendations: recommendations.slice(0, 15) });
  } catch (err) {
    next(err);
  }
}

export async function getMutualFriends(userId, targetId, limit = 5) {
  if (!userId || !targetId || userId === targetId) {
    return { mutualCount: 0, mutualFriends: [] };
  }
  try {
    const [userFriendsRes, targetFriendsRes] = await Promise.all([
      supabaseAdmin.from('friends').select('friend_id').eq('user_id', userId),
      supabaseAdmin.from('friends').select('friend_id').eq('user_id', targetId),
    ]);

    const userFriendIds = new Set((userFriendsRes.data || []).map(r => r.friend_id));
    const targetFriendIds = (targetFriendsRes.data || []).map(r => r.friend_id);
    const mutualIds = targetFriendIds.filter(id => userFriendIds.has(id));

    const mutualCount = mutualIds.length;
    if (mutualCount === 0) {
      return { mutualCount: 0, mutualFriends: [] };
    }

    const sampleIds = mutualIds.slice(0, limit);
    const { data: mutualUsers } = await supabaseAdmin
      .from('users')
      .select('id, first_name, last_name, avatar, avatar_color, university, major')
      .in('id', sampleIds);

    return {
      mutualCount,
      mutualFriends: (mutualUsers || []).map(u => ({
        id: u.id,
        firstName: u.first_name,
        lastName: u.last_name,
        first_name: u.first_name,
        last_name: u.last_name,
        name: `${u.first_name || ''} ${u.last_name || ''}`.trim(),
        avatar: u.avatar,
        avatarColor: u.avatar_color,
        avatar_color: u.avatar_color,
        university: u.university,
        major: u.major,
      })),
    };
  } catch (err) {
    console.error('[getMutualFriends] Error:', err);
    return { mutualCount: 0, mutualFriends: [] };
  }
}

export async function getMutualFriendsEndpoint(req, res, next) {
  try {
    const userId = req.user.id;
    const targetId = req.params.userId;
    const result = await getMutualFriends(userId, targetId, 10);
    res.json(result);
  } catch (err) {
    next(err);
  }
}
