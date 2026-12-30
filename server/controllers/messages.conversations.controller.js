// Conversation inbox controller: lists team chats, DM threads, unread counts, and pins.

import { supabaseAdmin } from '../config/supabase.js';
import { authorizeRoom } from '../authz/rooms.js';
import { isUuid, unwrap } from '../utils/http.js';
import { buildDirectRoomId } from './messages.shared.js';

export async function getTeamConversations(req, res, next) {
  try {
    const myId = req.user.id;

    const { data: memberships, error: memErr } = await supabaseAdmin
      .from('team_members')
      .select('team_id, role')
      .eq('user_id', myId);

    if (memErr) throw memErr;
    if (!memberships || memberships.length === 0) return res.json({ teams: [] });

    const teamIds = memberships.map((m) => m.team_id);

    const { data: teams, error: teamErr } = await supabaseAdmin
      .from('teams')
      .select('id, name, description, category')
      .in('id', teamIds);

    if (teamErr) throw teamErr;

    const { data: allMembers, error: membersErr } = await supabaseAdmin
      .from('team_members')
      .select('team_id')
      .in('team_id', teamIds);

    if (membersErr) throw membersErr;

    const memberCountMap = (allMembers || []).reduce((acc, row) => {
      acc[row.team_id] = (acc[row.team_id] || 0) + 1;
      return acc;
    }, {});

    const { data: recentMessages, error: msgErr } = await supabaseAdmin
      .from('messages')
      .select('room_id, content, created_at, sender:sender_id(first_name)')
      .in('room_id', teamIds)
      .order('created_at', { ascending: false })
      .limit(1000);

    if (msgErr) throw msgErr;

    const lastMessageMap = {};
    for (const msg of recentMessages || []) {
      if (!lastMessageMap[msg.room_id]) {
        lastMessageMap[msg.room_id] = {
          content: msg.content,
          senderName: msg.sender?.first_name || 'Someone',
          createdAt: msg.created_at,
        };
      }
    }

    const result = (teams || []).map((team) => {
      const membership = memberships.find((m) => m.team_id === team.id);
      return {
        _id: team.id,
        type: 'team',
        name: team.name,
        description: team.description,
        category: team.category,
        memberCount: memberCountMap[team.id] || 0,
        role: membership?.role || 'member',
        lastMessage: lastMessageMap[team.id] || null,
      };
    });

    result.sort((a, b) => {
      const timeA = a.lastMessage ? new Date(a.lastMessage.createdAt).getTime() : 0;
      const timeB = b.lastMessage ? new Date(b.lastMessage.createdAt).getTime() : 0;
      return timeB - timeA;
    });

    return res.json({ teams: result });
  } catch (err) {
    next(err);
  }
}

export async function getTeamMessages(req, res, next) {
  try {
    const { teamId } = req.params;
    const { skip = 0, limit = 50 } = req.query;
    const userId = req.user.id;

    const { data: mem } = await supabaseAdmin
      .from('team_members')
      .select('id')
      .eq('team_id', teamId)
      .eq('user_id', userId)
      .maybeSingle();
    if (!mem) return res.status(403).json({ error: 'Not a member of this team' });

    const { data: messages, error, count } = await supabaseAdmin
      .from('messages')
      .select('*, sender:sender_id(id, first_name, last_name, avatar, avatar_color)', { count: 'exact' })
      .eq('room_id', teamId)
      .range(parseInt(skip), parseInt(skip) + parseInt(limit) - 1)
      .order('created_at', { ascending: false });

    if (error) throw error;

    res.json({
      messages: (messages || []).reverse(),
      pagination: {
        total: count || 0,
        skip: parseInt(skip),
        limit: parseInt(limit),
        hasMore: parseInt(skip) + parseInt(limit) < (count || 0),
      },
      ok: true,
    });
  } catch (err) {
    next(err);
  }
}

export async function getConversations(req, res, next) {
  try {
    const myId = req.user.id;

    const { data: friendsData, error: friendsError } = await supabaseAdmin
      .from('friends')
      .select('friend_id')
      .eq('user_id', myId);

    if (friendsError) throw friendsError;

    const { data: msgRooms, error: msgRoomsError } = await supabaseAdmin
      .from('messages')
      .select('room_id')
      .like('room_id', `%${myId}%`);

    if (msgRoomsError) throw msgRoomsError;

    const partnerIds = new Set();
    if (friendsData) {
      friendsData.forEach((row) => {
        if (row.friend_id) partnerIds.add(row.friend_id);
      });
    }

    if (msgRooms) {
      msgRooms.forEach((m) => {
        if (m.room_id && m.room_id.includes('_')) {
          const parts = m.room_id.split('_');
          const other = parts.find((p) => p !== myId);
          if (other) partnerIds.add(other);
        }
      });
    }

    if (partnerIds.size === 0) {
      return res.json({ conversations: [] });
    }

    const partnerIdList = Array.from(partnerIds);
    const roomIds = partnerIdList.map((id) => buildDirectRoomId(myId, id));

    const [partnersRes, pinsRes, recentMsgsRes] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('id, first_name, last_name, avatar, avatar_color, online_status, last_seen, university, major')
        .in('id', partnerIdList),
      supabaseAdmin
        .from('conversation_pins')
        .select('room_id, pinned_at')
        .eq('user_id', myId),
      supabaseAdmin
        .from('messages')
        .select('id, room_id, content, type, sender_id, created_at, status, media_url, voice_url, read_by')
        .in('room_id', roomIds)
        .order('created_at', { ascending: false }),
    ]);

    if (partnersRes.error) throw partnersRes.error;

    const pinnedMap = new Map();
    (pinsRes.data || []).forEach((p) => {
      pinnedMap.set(p.room_id, p.pinned_at);
    });

    const lastMessageMap = new Map();
    const unreadCountMap = new Map();

    (recentMsgsRes.data || []).forEach((m) => {
      if (!lastMessageMap.has(m.room_id)) {
        lastMessageMap.set(m.room_id, {
          id: m.id,
          content: m.content,
          type: m.type,
          sender: m.sender_id,
          sender_id: m.sender_id,
          created_at: m.created_at,
          createdAt: m.created_at,
          status: m.status || 'sent',
        });
      }

      if (m.sender_id !== myId) {
        const isRead = m.read_by && Array.isArray(m.read_by) && m.read_by.includes(myId);
        if (!isRead) {
          unreadCountMap.set(m.room_id, (unreadCountMap.get(m.room_id) || 0) + 1);
        }
      }
    });

    const conversations = (partnersRes.data || []).map((friend) => {
      const roomId = buildDirectRoomId(myId, friend.id);
      const isPinned = pinnedMap.has(roomId);
      const pinnedAt = pinnedMap.get(roomId) || null;
      const lastMsgObj = lastMessageMap.get(roomId) || null;
      const unreadCount = unreadCountMap.get(roomId) || 0;

      const friendObj = {
        _id: friend.id,
        id: friend.id,
        first_name: friend.first_name,
        last_name: friend.last_name,
        firstName: friend.first_name,
        lastName: friend.last_name,
        name: `${friend.first_name || ''} ${friend.last_name || ''}`.trim(),
        avatar: friend.avatar,
        avatar_color: friend.avatar_color,
        avatarColor: friend.avatar_color,
        online_status: friend.online_status,
        onlineStatus: friend.online_status,
        last_seen: friend.last_seen,
        lastSeen: friend.last_seen,
        university: friend.university,
        major: friend.major,
      };

      return {
        _id: roomId,
        id: roomId,
        roomId,
        friendId: friend.id,
        friend: friendObj,
        user: friendObj,
        last_message: lastMsgObj,
        lastMessage: lastMsgObj,
        unread_count: unreadCount,
        unreadCount,
        is_pinned: isPinned,
        isPinned,
        pinnedAt,
      };
    });

    conversations.sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      if (a.isPinned && b.isPinned) {
        const pinTimeA = a.pinnedAt ? new Date(a.pinnedAt).getTime() : 0;
        const pinTimeB = b.pinnedAt ? new Date(b.pinnedAt).getTime() : 0;
        if (pinTimeA !== pinTimeB) return pinTimeB - pinTimeA;
      }

      const timeA = a.lastMessage ? new Date(a.lastMessage.createdAt || a.lastMessage.created_at).getTime() : 0;
      const timeB = b.lastMessage ? new Date(b.lastMessage.createdAt || b.lastMessage.created_at).getTime() : 0;
      if (timeA !== timeB) return timeB - timeA;

      const nameA = `${a.friend?.firstName || ''} ${a.friend?.lastName || ''}`.toLowerCase();
      const nameB = `${b.friend?.firstName || ''} ${b.friend?.lastName || ''}`.toLowerCase();
      return nameA.localeCompare(nameB);
    });

    res.json({ conversations });
  } catch (err) {
    next(err);
  }
}

export async function togglePinConversation(req, res, next) {
  try {
    const myId = req.user.id;
    const roomId = req.params.roomId || req.body?.roomId;
    if (!roomId) return res.status(400).json({ error: 'Missing roomId' });
    if (!(await authorizeRoom(myId, roomId))) return res.status(403).json({ error: 'You do not have access to this conversation.' });

    const { data: existing } = await supabaseAdmin
      .from('conversation_pins')
      .select('room_id')
      .eq('user_id', myId)
      .eq('room_id', roomId)
      .maybeSingle();

    if (existing) {
      await supabaseAdmin
        .from('conversation_pins')
        .delete()
        .eq('user_id', myId)
        .eq('room_id', roomId);

      return res.json({ ok: true, pinned: false, roomId });
    }

    await supabaseAdmin
      .from('conversation_pins')
      .insert({
        user_id: myId,
        room_id: roomId,
        pinned_at: new Date().toISOString(),
      });

    return res.json({ ok: true, pinned: true, roomId });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversation(req, res, next) {
  try {
    const { friendId } = req.params;
    const myId = req.user.id;
    if (!isUuid(friendId)) return res.status(404).json({ error: 'Conversation not found' });
    const ids = [myId, friendId].sort();
    const roomId1 = `${ids[0]}_${ids[1]}`;
    const roomId2 = `${ids[1]}_${ids[0]}`;
    // Only the caller's own messages: one person must not be able to erase what the other wrote.
    unwrap(await supabaseAdmin.from('messages').delete().eq('sender_id', myId).in('room_id', [roomId1, roomId2]));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}
