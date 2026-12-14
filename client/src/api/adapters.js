// Converts backend JSON (shapes in server/API.md) into the shapes the UI uses, and form data into request bodies.
// The example data in mockApi.js still uses the prototype's names (pitch, role, handle, teamId, track as text),
// so each field falls back to those. No component reads backend JSON directly.

import { EVENT } from '../config.js';

const pick = (obj, ...keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null);

// Skill keys from AGENTS.md §6. Unknown values (the example data's free-text skills) are shown as they are.
const SKILL_LABELS = {
  frontend: 'Frontend',
  backend: 'Backend',
  mobile: 'Mobile',
  ai_ml: 'AI / ML',
  data: 'Data',
  design: 'Design',
  hardware: 'Hardware',
  devops: 'DevOps',
  gamedev: 'Game dev',
  security: 'Security',
  business: 'Business',
};

/** UI shape: { id, name, role, handle, bio, school, grade, skills[], lookingForTeam } */
export function toPerson(raw) {
  const skills = (raw.skills ?? []).map((skill) => SKILL_LABELS[skill] ?? skill);
  return {
    id: String(raw.id),
    name: raw.name || 'Unnamed hacker', // a new account has an empty name until the profile is filled in
    role: raw.role ?? skills[0] ?? '', // the backend has no role, so the first skill stands in for it
    handle: raw.github ?? raw.handle ?? '',
    bio: raw.bio ?? '',
    school: raw.school ?? '',
    grade: gradeLabel(raw.grade),
    skills,
    lookingForTeam: raw.lookingForTeam ?? !raw.teamId,
  };
}

/**
 * UI shape: { id, name, track, pitch, stack[], members[] (each with isLeader, leader first), openRoles[], size }
 * size = how many people the team wants in total (its seats). Without targetSize it's members + open roles,
 * kept within the event's team size.
 */
export function toTeam(raw) {
  const leaderId = String(raw.leaderId ?? raw.members[0]?.id);
  const members = raw.members
    .map((member) => ({ ...toPerson(member), isLeader: String(member.id) === leaderId }))
    .sort((a, b) => b.isLeader - a.isLeader);
  const openRoles = raw.openRoles ?? [];
  const wanted = Number(raw.targetSize ?? raw.size) || members.length + openRoles.length;
  return {
    id: String(raw.id),
    name: raw.name,
    track: trackLabel(raw.track), // hidden on the site while EVENT.tracks is empty
    pitch: raw.project?.title ?? raw.pitch ?? '',
    stack: raw.stack ?? [],
    members,
    openRoles,
    size: Math.min(EVENT.teamSize.max, Math.max(EVENT.teamSize.min, members.length, wanted)),
  };
}

/** Registration form → POST /teams body */
export function toRegistrationBody(form) {
  return {
    teamName: form.teamName,
    captainName: form.captainName,
    email: form.email,
    teamSize: Number(form.teamSize),
    ...(form.track ? { track: form.track } : {}), // only sent once tracks exist
    lookingForMembers: Boolean(form.lookingForMembers),
  };
}

/** POST /teams response → { team, captainId } */
export function fromRegistrationResponse(raw) {
  const team = toTeam(raw.team ?? raw);
  const captainId = String(pick(raw, 'captainId', 'captain_id') ?? pick(raw.captain, 'id') ?? team.members[0]?.id ?? '');
  return { team, captainId };
}

// Admin-written text comes in Bulgarian and optionally English; Bulgarian is the site's default (AGENTS.md §9).
function trackLabel(track) {
  if (!track) return '';
  return (typeof track === 'string' ? track : track.nameBg ?? track.nameEn).toUpperCase();
}

// '8'–'12' are school grades, 'uni1'–'uni6' university years (AGENTS.md §6).
function gradeLabel(grade) {
  if (!grade) return '';
  return grade.startsWith('uni') ? `University, year ${grade.slice(3)}` : grade;
}
