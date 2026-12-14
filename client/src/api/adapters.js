// Converts backend JSON into the shapes the UI uses (and form data into request bodies).
// If your backend names fields differently, change them HERE only — no component needs to change.
// Both camelCase and snake_case field names are accepted out of the box.

import { EVENT } from '../config.js';

const pick = (obj, ...keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null);

/** UI shape: { id, name, role } */
export function toMember(raw) {
  return {
    id: String(pick(raw, 'id', 'personId', 'person_id')),
    name: pick(raw, 'name', 'fullName', 'full_name') ?? 'Unknown',
    role: pick(raw, 'role', 'title') ?? '',
  };
}

/**
 * UI shape: { id, name, track, pitch, stack[], members[], openRoles[], size }
 * size = how many people the team wants in total (its seats on the home page). If the backend doesn't send it,
 * it's members + open roles, kept within the event's team size.
 */
export function toTeam(raw) {
  const members = (pick(raw, 'members') ?? []).map(toMember);
  const openRoles = pick(raw, 'openRoles', 'open_roles') ?? [];
  const wanted = Number(pick(raw, 'size', 'teamSize', 'team_size', 'targetSize', 'target_size')) || members.length + openRoles.length;
  return {
    id: String(pick(raw, 'id', 'teamId', 'team_id')),
    name: pick(raw, 'name', 'teamName', 'team_name') ?? 'Unnamed team',
    track: (pick(raw, 'track') ?? '').toUpperCase(), // optional: hidden on the site while EVENT.tracks is empty
    pitch: pick(raw, 'pitch', 'idea', 'description') ?? '',
    stack: pick(raw, 'stack', 'techStack', 'tech_stack') ?? [],
    members,
    openRoles,
    size: Math.min(EVENT.teamSize.max, Math.max(EVENT.teamSize.min, members.length, wanted)),
  };
}

/** UI shape: { id, name, role, handle, bio, skills[], teamId } */
export function toPerson(raw) {
  return {
    ...toMember(raw),
    handle: pick(raw, 'handle', 'github', 'githubHandle', 'github_handle') ?? '',
    bio: pick(raw, 'bio', 'about') ?? '',
    skills: pick(raw, 'skills') ?? [],
    teamId: pick(raw, 'teamId', 'team_id') ? String(pick(raw, 'teamId', 'team_id')) : null,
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
