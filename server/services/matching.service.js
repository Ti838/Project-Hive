// Explainable matching between people and projects. Uses only skills, interests, discipline,
// availability and shared university. Protected or sensitive attributes are never read.

export const skillName = (s) => (typeof s === 'string' ? s : s?.name || '').trim();
const norm = (s) => skillName(s).toLowerCase();
const unique = (list) => [...new Set((Array.isArray(list) ? list : []).map(norm).filter(Boolean))];

const WEIGHTS = { skills: 60, interest: 15, availability: 15, university: 10 };

/**
 * Scores one person against one project.
 * @returns {{score: number, matchedSkills: string[], missingSkills: string[], reasons: string[]}}
 */
export function scoreMatch(person, project) {
  const wanted = unique([...(project.required_skills || []), ...(project.tech_stack || [])]);
  const has = new Set(unique(person.skills));
  const matched = wanted.filter((s) => has.has(s));
  const missing = unique(project.required_skills).filter((s) => !has.has(s));
  const reasons = [];
  let score = 0;

  if (wanted.length && matched.length) {
    score += WEIGHTS.skills * (matched.length / wanted.length);
    reasons.push(`Knows ${matched.slice(0, 4).join(', ')}${matched.length > 4 ? ` and ${matched.length - 4} more` : ''}`);
  }
  const topics = unique([project.category, ...(project.tags || [])]);
  const interests = unique([...(person.interests || []), person.major]);
  const shared = topics.filter((t) => interests.some((i) => i.includes(t) || t.includes(i)));
  if (shared.length) {
    score += WEIGHTS.interest;
    reasons.push(`Interested in ${shared.slice(0, 2).join(' and ')}`);
  }
  const hours = Number(person.hours_per_week) || 0;
  const available = /available|open/i.test(person.status || '') && !/unavailable|not available/i.test(person.status || '');
  if (available && hours >= 5) {
    score += WEIGHTS.availability * Math.min(1, hours / 15);
    reasons.push(`Available ${hours} hours a week`);
  }
  if (person.university_id && person.university_id === project.university_id) {
    score += WEIGHTS.university;
    reasons.push('Same university');
  }
  return { score: Math.round(score), matchedSkills: matched, missingSkills: missing, reasons };
}

/** Which required skills nobody on the team has yet. */
export function skillGap(project, members) {
  const covered = new Set(members.flatMap((m) => unique(m.skills)));
  const required = unique(project.required_skills);
  return { covered: required.filter((s) => covered.has(s)), missing: required.filter((s) => !covered.has(s)) };
}
