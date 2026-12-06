// User skills controller: replace/add/remove profile skills and peer endorsements.

import { supabaseAdmin } from '../config/supabase.js';
import { toClient } from './users.shared.js';

export async function updateSkills(req, res, next) {
  try {
    const userId = req.user.id;
    const { skills } = req.body;

    await supabaseAdmin.from('skills').delete().eq('user_id', userId);

    if (skills && skills.length > 0) {
      const skillRows = skills.map(s => ({ user_id: userId, name: s.name, level: s.level || 'intermediate' }));
      await supabaseAdmin.from('skills').insert(skillRows);
    }

    const { data: user } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
    res.json({ message: 'Skills updated', user: toClient(user) });
  } catch (err) {
    next(err);
  }
}

export async function addSkill(req, res, next) {
  try {
    const userId = req.user.id;
    const { name, level = 'intermediate' } = req.body;

    const { data: existing } = await supabaseAdmin
      .from('skills').select('id').eq('user_id', userId).ilike('name', name).single();

    if (existing) return res.status(400).json({ error: 'Skill already added' });

    await supabaseAdmin.from('skills').insert({ user_id: userId, name, level });
    const { data: user } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
    res.json({ message: 'Skill added', user: toClient(user) });
  } catch (err) {
    next(err);
  }
}

export async function removeSkill(req, res, next) {
  try {
    const userId = req.user.id;
    const { skillName } = req.body;

    await supabaseAdmin.from('skills').delete().eq('user_id', userId).eq('name', skillName);
    const { data: user } = await supabaseAdmin.from('users').select('*').eq('id', userId).single();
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

    const { data: skill } = await supabaseAdmin
      .from('skills').select('id, endorsements').eq('id', skillId).eq('user_id', userId).single();
    if (!skill) return res.status(404).json({ error: 'Skill not found' });

    const { data: existing } = await supabaseAdmin
      .from('skill_endorsements').select('id').eq('skill_id', skillId).eq('endorser_id', endorserId).maybeSingle();

    if (existing) {
      await supabaseAdmin.from('skill_endorsements').delete().eq('id', existing.id);
      const newCount = Math.max(0, (skill.endorsements || 0) - 1);
      await supabaseAdmin.from('skills').update({ endorsements: newCount }).eq('id', skillId);
      return res.json({ endorsed: false, endorsements: newCount });
    }

    await supabaseAdmin.from('skill_endorsements').insert({ skill_id: skillId, endorser_id: endorserId });
    const newCount = (skill.endorsements || 0) + 1;
    await supabaseAdmin.from('skills').update({ endorsements: newCount }).eq('id', skillId);

    const { data: endorser } = await supabaseAdmin.from('users').select('first_name, last_name').eq('id', endorserId).single();
    await supabaseAdmin.from('notifications').insert({
      user_id: userId,
      type: 'skill_endorsed',
      title: 'Skill Endorsed!',
      message: `${endorser?.first_name} ${endorser?.last_name} endorsed your skill`,
      data: { skillId, endorserId },
    });

    res.json({ endorsed: true, endorsements: newCount });
  } catch (err) {
    next(err);
  }
}
