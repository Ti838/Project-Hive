// User skills controller: replace/add/remove profile skills and peer endorsements.

import { supabaseAdmin } from '../config/supabase.js';
import { toClient } from './users.shared.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSkillName(skill) {
  if (typeof skill === 'string') return skill.trim();
  if (skill && typeof skill === 'object' && skill.name) return String(skill.name).trim();
  return '';
}

function normalizeSkillsList(rawSkills) {
  if (!Array.isArray(rawSkills)) return [];
  return rawSkills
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
    .filter(Boolean);
}

export async function updateSkills(req, res, next) {
  try {
    const userId = req.user.id;
    const normalized = normalizeSkillsList(req.body?.skills);

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .update({ skills: normalized })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;
    res.json({ message: 'Skills updated', user: toClient(user) });
  } catch (err) {
    next(err);
  }
}

export async function addSkill(req, res, next) {
  try {
    const userId = req.user.id;
    const cleanName = String(req.body?.name || '').trim();
    const level = req.body?.level || 'intermediate';

    if (!cleanName) return res.status(400).json({ error: 'Skill name is required' });

    const { data: existingUser, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('skills')
      .eq('id', userId)
      .single();

    if (fetchErr) throw fetchErr;

    const currentSkills = Array.isArray(existingUser?.skills) ? existingUser.skills : [];
    const duplicate = currentSkills.some((s) => getSkillName(s).toLowerCase() === cleanName.toLowerCase());
    if (duplicate) return res.status(400).json({ error: 'Skill already added' });

    const updatedSkills = [...currentSkills, { name: cleanName, level, endorsements: 0 }];
    const { data: user, error } = await supabaseAdmin
      .from('users')
      .update({ skills: updatedSkills })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;
    res.json({ message: 'Skill added', user: toClient(user) });
  } catch (err) {
    next(err);
  }
}

export async function removeSkill(req, res, next) {
  try {
    const userId = req.user.id;
    const targetName = String(req.body?.skillName || '').trim().toLowerCase();

    const { data: existingUser, error: fetchErr } = await supabaseAdmin
      .from('users')
      .select('skills')
      .eq('id', userId)
      .single();

    if (fetchErr) throw fetchErr;

    const currentSkills = Array.isArray(existingUser?.skills) ? existingUser.skills : [];
    const updatedSkills = currentSkills.filter((s) => getSkillName(s).toLowerCase() !== targetName);

    const { data: user, error } = await supabaseAdmin
      .from('users')
      .update({ skills: updatedSkills })
      .eq('id', userId)
      .select('*')
      .single();

    if (error) throw error;
    res.json({ message: 'Skill removed', user: toClient(user) });
  } catch (err) {
    next(err);
  }
}

// POST /api/users/:userId/skills/:skillId/endorse — toggle endorsement
export async function endorseSkill(req, res, next) {
  try {
    const endorserId = req.user.id;
    const { userId, skillId } = req.params;

    if (endorserId === userId) return res.status(400).json({ error: 'You cannot endorse your own skills' });

    const rawSkillParam = decodeURIComponent(skillId || '').trim();
    if (!rawSkillParam) return res.status(404).json({ error: 'Skill not found' });

    const { data: targetUser, error: userErr } = await supabaseAdmin
      .from('users')
      .select('id, skills')
      .eq('id', userId)
      .maybeSingle();

    if (userErr) throw userErr;
    if (!targetUser) return res.status(404).json({ error: 'User not found' });

    let catalogSkill = null;
    if (UUID_RE.test(rawSkillParam)) {
      const { data } = await supabaseAdmin
        .from('skills')
        .select('id, name')
        .eq('id', rawSkillParam)
        .maybeSingle();
      catalogSkill = data;
    }

    const userSkills = Array.isArray(targetUser.skills) ? [...targetUser.skills] : [];
    const lookupName = (catalogSkill?.name || rawSkillParam).toLowerCase();
    const matchIndex = userSkills.findIndex((s) => (
      (s && typeof s === 'object' && s.id && s.id === rawSkillParam)
      || getSkillName(s).toLowerCase() === lookupName
    ));

    if (matchIndex === -1 && !catalogSkill) {
      return res.status(404).json({ error: 'Skill not found' });
    }

    const matchedName = matchIndex !== -1 ? getSkillName(userSkills[matchIndex]) : catalogSkill.name;
    if (!catalogSkill) {
      const { data: byName } = await supabaseAdmin
        .from('skills')
        .select('id, name')
        .ilike('name', matchedName)
        .maybeSingle();

      if (byName) {
        catalogSkill = byName;
      } else {
        const { data: created, error: createErr } = await supabaseAdmin
          .from('skills')
          .insert({ name: matchedName })
          .select('id, name')
          .single();
        if (createErr) throw createErr;
        catalogSkill = created;
      }
    }

    const { data: existing } = await supabaseAdmin
      .from('skill_endorsements')
      .select('id')
      .eq('user_id', userId)
      .eq('skill_id', catalogSkill.id)
      .eq('endorsed_by', endorserId)
      .maybeSingle();

    let endorsed = false;
    if (existing) {
      await supabaseAdmin.from('skill_endorsements').delete().eq('id', existing.id);
    } else {
      const { error: insertErr } = await supabaseAdmin
        .from('skill_endorsements')
        .insert({ user_id: userId, skill_id: catalogSkill.id, endorsed_by: endorserId });
      if (insertErr) throw insertErr;
      endorsed = true;
    }

    const { count } = await supabaseAdmin
      .from('skill_endorsements')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('skill_id', catalogSkill.id);

    const newCount = count || 0;
    if (matchIndex !== -1) {
      const currentEntry = userSkills[matchIndex];
      userSkills[matchIndex] = typeof currentEntry === 'object'
        ? { ...currentEntry, name: matchedName, endorsements: newCount }
        : { name: matchedName, level: 'intermediate', endorsements: newCount };
      await supabaseAdmin.from('users').update({ skills: userSkills }).eq('id', userId);
    }

    if (endorsed) {
      const { data: endorser } = await supabaseAdmin
        .from('users')
        .select('first_name, last_name')
        .eq('id', endorserId)
        .maybeSingle();

      await supabaseAdmin.from('notifications').insert({
        user_id: userId,
        type: 'skill_endorsed',
        title: 'Skill Endorsed!',
        message: `${endorser?.first_name || 'A teammate'} ${endorser?.last_name || ''} endorsed your ${matchedName} skill`.trim(),
        data: { skillId: catalogSkill.id, skillName: matchedName, endorserId },
      });
    }

    res.json({ endorsed, endorsements: newCount });
  } catch (err) {
    next(err);
  }
}
