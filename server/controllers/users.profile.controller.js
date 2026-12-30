// User profile controller: self/peer profiles, profile edits, and social connection lists.

import { supabaseAdmin } from '../config/supabase.js';
import { getIo } from '../services/socket.service.js';
import { computeRelationshipState, getMutualFriends } from './friends.controller.js';
import {
  DEFAULT_USER_SETTINGS,
  checkProfileAccess,
  fetchUserProfileCounts,
  toClient,
  toPublicClient,
  uploadBase64ToStorage,
} from './users.shared.js';

export async function getCurrentUser(req, res, next) {
  try {
    const userId = req.user.id;
    const userEmail = (req.user.email || '').toLowerCase();
    const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || '').toLowerCase();
    const isAdminUser = userId === 'admin' || req.user.role === 'admin' || (ADMIN_EMAIL && userEmail === ADMIN_EMAIL);

    if (userId === 'admin') {
      const { data: dbUser } = await supabaseAdmin
        .from('users')
        .select('*')
        .eq('email', userEmail || ADMIN_EMAIL)
        .maybeSingle();

      if (!dbUser) {
        return res.json({
          id: 'admin',
          email: userEmail || ADMIN_EMAIL,
          firstName: 'Super',
          lastName: 'Admin',
          first_name: 'Super',
          last_name: 'Admin',
          role: 'admin',
          is_verified: true,
          isVerified: true,
          friendCount: 0,
          followerCount: 0,
          followingCount: 0,
          projectCount: 0,
          postCount: 0,
          teamsCount: 0,
          communitiesCount: 0,
        });
      }

      const clientAdmin = toClient(dbUser);
      clientAdmin.role = 'admin';
      return res.json(clientAdmin);
    }

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (error || !user) return res.status(404).json({ error: 'User not found' });

    const counts = await fetchUserProfileCounts(userId);
    const clientUser = toClient(user);
    if (isAdminUser) {
      clientUser.role = 'admin';
    }
    Object.assign(clientUser, counts);

    res.json(clientUser);
  } catch (err) {
    next(err);
  }
}

export async function getUserProfile(req, res, next) {
  try {
    const { id } = req.params;
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', id)
      .single();

    if (error || !user || user.is_banned) return res.status(404).json({ error: 'User not found' });

    const requesterId = req.user?.id;
    let friendshipStatus = 'none';
    if (requesterId) {
      friendshipStatus = await computeRelationshipState(requesterId, id);
    }

    if (friendshipStatus === 'BLOCKED_BY_OTHER') return res.status(404).json({ error: 'User not found' });

    const counts = await fetchUserProfileCounts(id);

    let mutualInfo = { mutualCount: 0, mutualFriends: [] };
    if (requesterId && requesterId !== id) {
      mutualInfo = await getMutualFriends(requesterId, id, 6);
    }

    const isFriend = friendshipStatus === 'FRIEND';
    const showDetails = user.is_public || friendshipStatus === 'SELF' || isFriend;

    if (!showDetails) {
      return res.json({
        id: user.id,
        firstName: user.first_name,
        lastName: user.last_name,
        avatar: user.avatar,
        avatarColor: user.avatar_color,
        university: user.university,
        major: user.major,
        isPublic: user.is_public,
        isLocked: true,
        friendshipStatus,
        mutualCount: mutualInfo.mutualCount,
        mutualFriends: mutualInfo.mutualFriends,
        ...counts,
      });
    }

    const clientUser = friendshipStatus === 'SELF' ? toClient(user) : toPublicClient(user);
    clientUser.friendshipStatus = friendshipStatus;
    clientUser.isLocked = false;
    clientUser.mutualCount = mutualInfo.mutualCount;
    clientUser.mutualFriends = mutualInfo.mutualFriends;
    Object.assign(clientUser, counts);
    res.json(clientUser);
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req, res, next) {
  try {
    const userId = req.user.id;
    const body = req.body || {};

    const firstName = body.firstName !== undefined ? body.firstName : body.first_name;
    const lastName = body.lastName !== undefined ? body.lastName : body.last_name;
    const bio = body.bio;
    const university = body.university;
    const major = body.major !== undefined ? body.major : body.department;
    const yearOfStudy = body.yearOfStudy !== undefined ? body.yearOfStudy : body.year_of_study;
    let avatar = body.avatar;
    let bannerImage = body.bannerImage !== undefined ? body.bannerImage : (body.banner_image !== undefined ? body.banner_image : body.banner);
    const avatarColor = body.avatarColor !== undefined ? body.avatarColor : body.avatar_color;
    const status = body.status;
    const hoursPerWeek = body.hoursPerWeek !== undefined ? body.hoursPerWeek : body.hours_per_week;
    const github = body.github !== undefined ? body.github : body.github_url;
    const linkedin = body.linkedin !== undefined ? body.linkedin : body.linkedin_url;
    const portfolio = body.portfolio !== undefined ? body.portfolio : body.portfolio_url;
    const isPublic = body.isPublic !== undefined ? body.isPublic : body.is_public;
    const skills = body.skills;
    const settings = body.settings;

    if (avatar && typeof avatar === 'string' && avatar.startsWith('data:image/')) {
      avatar = await uploadBase64ToStorage(avatar, 'avatars', userId, 'avatar');
    }
    if (bannerImage && typeof bannerImage === 'string' && bannerImage.startsWith('data:image/')) {
      bannerImage = await uploadBase64ToStorage(bannerImage, 'banners', userId, 'banner');
    }

    const tooLong = Object.entries({ firstName: [firstName, 100], lastName: [lastName, 100], bio: [bio, 2000], university: [university, 255], major: [major, 255], github: [github, 255], linkedin: [linkedin, 255], portfolio: [portfolio, 255] })
      .find(([, [value, max]]) => typeof value === 'string' && value.length > max);
    if (tooLong) return res.status(400).json({ error: `${tooLong[0]} is too long.` });
    for (const image of [avatar, bannerImage]) {
      if (typeof image === 'string' && image.startsWith('data:')) return res.status(415).json({ error: 'The image could not be stored. Use a PNG, JPEG, WebP or GIF file.' });
    }

    const updates = {};
    for (const [key, column, max] of [['country', 'country', 100], ['academicLevel', 'academic_level', 50], ['department', 'department', 255]]) {
      if (typeof body[key] === 'string') updates[column] = body[key].trim().slice(0, max) || null;
    }
    if (Array.isArray(body.interests)) updates.interests = [...new Set(body.interests.map((i) => String(i).trim().slice(0, 60)).filter(Boolean))].slice(0, 30);
    if (body.collaborationPreferences && typeof body.collaborationPreferences === 'object') {
      const { remote, roles, languages } = body.collaborationPreferences;
      const strings = (v) => (Array.isArray(v) ? v.map((x) => String(x).slice(0, 60)).slice(0, 10) : []);
      updates.collaboration_preferences = { remote: remote === true, roles: strings(roles), languages: strings(languages) };
    }
    if (firstName !== undefined) updates.first_name = firstName;
    if (lastName !== undefined) updates.last_name = lastName;
    if (bio !== undefined) updates.bio = bio;
    if (university !== undefined) updates.university = university;
    if (major !== undefined) updates.major = major;
    if (yearOfStudy !== undefined) updates.year_of_study = yearOfStudy ? parseInt(yearOfStudy) : null;
    if (avatar !== undefined) updates.avatar = avatar;
    if (bannerImage !== undefined) updates.banner_image = bannerImage;
    if (avatarColor !== undefined) updates.avatar_color = avatarColor;
    if (status !== undefined) updates.status = status;
    if (hoursPerWeek !== undefined) updates.hours_per_week = hoursPerWeek ? parseInt(hoursPerWeek) : 10;
    if (github !== undefined) updates.github = github;
    if (linkedin !== undefined) updates.linkedin = linkedin;
    if (portfolio !== undefined) updates.portfolio = portfolio;
    if (isPublic !== undefined) updates.is_public = isPublic;

    if (skills !== undefined) {
      const normalizedSkills = Array.isArray(skills)
        ? skills
            .map((s) => {
              if (typeof s === 'string') {
                const clean = s.trim();
                return clean || null;
              }
              if (s && typeof s === 'object' && s.name) {
                const cleanName = String(s.name).trim();
                if (!cleanName) return null;
                return { ...s, name: cleanName, level: s.level || 'intermediate' };
              }
              return null;
            })
            .filter(Boolean)
        : [];
      updates.skills = normalizedSkills;
    }

    const { data: existing } = await supabaseAdmin
      .from('users')
      .select('*')
      .eq('id', userId)
      .single();

    if (settings !== undefined && typeof settings === 'object' && settings !== null) {
      const currentSettings = (existing?.settings && typeof existing.settings === 'object')
        ? existing.settings
        : DEFAULT_USER_SETTINGS;
      updates.settings = { ...currentSettings, ...settings };
    }

    const merged = { ...existing, ...updates };
    const finalSkills = updates.skills !== undefined ? updates.skills : (existing?.skills || []);
    const fields = [
      merged.first_name && merged.last_name,
      merged.avatar || merged.avatar_color,
      merged.bio && merged.bio.length > 10,
      merged.university,
      merged.major,
      merged.year_of_study,
      finalSkills.length > 0,
      merged.github || merged.linkedin || merged.portfolio,
    ];
    updates.completion_percentage = Math.round((fields.filter(Boolean).length / fields.length) * 100);

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .update(updates)
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;

    if (status !== undefined || body.onlineStatus !== undefined || body.online_status !== undefined) {
      const io = getIo();
      if (io) {
        io.emit('user:status_changed', {
          userId,
          status: user.status || 'available',
          onlineStatus: user.online_status || 'online',
          timestamp: new Date().toISOString(),
        });
      }
    }

    res.json({ message: 'Profile updated successfully', user: toClient(user) });
  } catch (err) {
    console.error('[ProjectHive] Update profile error:', err);
    next(err);
  }
}

export async function getUserFriends(req, res, next) {
  try {
    const { id } = req.params;
    const access = await checkProfileAccess(req.user?.id, id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { data: rows, error } = await supabaseAdmin
      .from('friends')
      .select('friend:friend_id(id, first_name, last_name, avatar, avatar_color, online_status, last_seen, university, major)')
      .eq('user_id', id);
    if (error) throw error;

    res.json({ friends: (rows || []).map(r => r.friend).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function getUserFollowers(req, res, next) {
  try {
    const { id } = req.params;
    const access = await checkProfileAccess(req.user?.id, id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { data: rows, error } = await supabaseAdmin
      .from('follows')
      .select('follower:follower_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('following_id', id);
    if (error) return res.json({ followers: [] });

    res.json({ followers: (rows || []).map(r => r.follower).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}

export async function getUserFollowing(req, res, next) {
  try {
    const { id } = req.params;
    const access = await checkProfileAccess(req.user?.id, id);
    if (!access.allowed) return res.status(access.status).json({ error: access.error });

    const { data: rows, error } = await supabaseAdmin
      .from('follows')
      .select('following:following_id(id, first_name, last_name, avatar, avatar_color, university, major)')
      .eq('follower_id', id);
    if (error) return res.json({ following: [] });

    res.json({ following: (rows || []).map(r => r.following).filter(Boolean) });
  } catch (err) {
    next(err);
  }
}
