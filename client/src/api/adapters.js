// Converts backend JSON (shapes in server/API.md) into the shapes the UI uses, and form data into request bodies.
// The example data in mockApi.js still uses the prototype's names (pitch, displayRole, handle, teamId, track as text),
// so each field falls back to those. No component reads backend JSON directly.

import { EVENT } from '../config.js';
import { formatDate, formatDateRange, localized } from '../i18n/format.js';
import i18n from '../i18n/i18n.js';

const pick = (obj, ...keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null);

// `name` may be empty, and `skills`, `role` and `grade` stay as the API sends them: components translate them when they
// render, so they follow the language switch (personName and skillName in i18n/format.js).

/** UI shape: { id, name, role, handle, bio, school, grade, skills[], avatar, lookingForTeam } (avatar: the `v1.` doodle or null) */
export function toPerson(raw) {
  const skills = raw.skills ?? [];
  return {
    id: String(raw.id),
    name: raw.name ?? '', // a new account has an empty name until the profile is filled in
    role: raw.displayRole ?? skills[0] ?? '', // real profiles have no job title, so the first skill stands in for it
    handle: raw.github ?? raw.handle ?? '',
    bio: raw.bio ?? '',
    school: raw.school ?? '',
    grade: raw.grade ?? '',
    skills,
    avatar: raw.avatar ?? null,
    lookingForTeam: raw.lookingForTeam ?? !raw.teamId,
  };
}

/**
 * UI shape: { id, name, track, pitch, project, stack[], members[] (each with isLeader, leader first), openRoles[], size,
 * targetSize, mentor }
 * size = how many people the team wants in total (its seats): targetSize if the team set one, else the event's
 * maximum, so a team stays open until it's full. Never below its member count.
 */
export function toTeam(raw) {
  const leaderId = String(raw.leaderId ?? raw.members[0]?.id);
  const members = raw.members
    .map((member) => ({ ...toPerson(member), isLeader: String(member.id) === leaderId }))
    .sort((a, b) => b.isLeader - a.isLeader);
  const openRoles = raw.openRoles ?? [];
  const wanted = Number(raw.targetSize) || EVENT.teamSize.max;
  return {
    id: String(raw.id),
    name: raw.name,
    // { nameBg, nameEn } or null. The example data has it as plain text.
    track: typeof raw.track === 'string' ? { nameBg: raw.track } : raw.track ?? null,
    pitch: raw.project?.title ?? raw.pitch ?? '',
    // { title, description, repoUrl, websiteUrl }, each a string or null, for the team tools. The example data has none.
    project: raw.project ?? null,
    stack: raw.stack ?? [],
    members,
    openRoles,
    size: Math.min(EVENT.teamSize.max, Math.max(EVENT.teamSize.min, members.length, wanted)),
    targetSize: raw.targetSize ?? null, // as the leader set it (2–5), or null, for the team tools
    mentor: raw.mentor ?? null, // the API's mentor fields (server/API.md, "Public teams"), or null
  };
}

/**
 * GET /me → { user, team, joinRequests, invitations }. `user` is null when signed out, otherwise the API's own fields
 * (server/API.md: name, email, role, isProfileComplete, …). `team` is a toTeam team plus its `inviteToken`, or null.
 */
export function toMe(raw) {
  return {
    user: raw.user ?? null,
    team: raw.team ? { ...toTeam(raw.team), inviteToken: raw.team.inviteToken } : null,
    joinRequests: raw.joinRequests ?? [],
    invitations: raw.invitations ?? [],
  };
}

/** GET /leaderboard → { published, results[] } in leaderboard order; no results until it's published. */
export function toLeaderboard(raw) {
  const results = (raw.results ?? []).map(({ team, ...result }) => ({ ...result, teamName: team.name, projectTitle: team.projectTitle }));
  return { published: raw.published, results };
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

// Event dates are Sofia dates, wherever the visitor is.
const DAY_NUMBERS = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Sofia', day: 'numeric', month: 'numeric', year: 'numeric' });

/**
 * GET /settings → what the site shows about the event, in the active language.
 * Anything an admin hasn't set becomes a placeholder: never guess an event fact.
 */
export function toEventSettings(raw) {
  const startsAt = raw.startsAt ? new Date(raw.startsAt) : null;
  const endsAt = raw.endsAt ? new Date(raw.endsAt) : null;
  let datesText = i18n.t('event.dateTba'); // the dates as written in a sentence
  if (startsAt) datesText = (endsAt ? formatDateRange(startsAt, endsAt) : formatDate(startsAt)) || datesText;
  // localized() falls back to Bulgarian; the last fallback covers text an admin wrote in English only
  const text = (field) => localized(raw, field) || raw[`${field}En`];
  return {
    dates: datesText.toUpperCase(),
    datesText,
    calendar: startsAt && toCalendar(startsAt, endsAt),
    venue: toVenue(text('location')),
    theme: (text('theme') || i18n.t('event.themeUnset')).toUpperCase(),
    themeRevealed: Boolean(raw.themeRevealed),
    signUp: toSignUp(raw.registrationDeadline),
    discordUrl: raw.discordUrl || null,
    banner: text('banner') || null,
    leaderboardPublished: Boolean(raw.leaderboardPublished),
  };
}

/** GET /sponsors → the first alpha sponsor gets the big card, partners their own strip, the rest the sponsor strip. */
export function toSponsors(raw) {
  const all = raw.map((s) => ({ name: s.name, tier: s.tier.toUpperCase(), logo: s.logoUrl, url: s.websiteUrl }));
  const headlineSponsor = all.find((s) => s.tier === 'ALPHA') ?? null;
  return {
    headlineSponsor,
    sponsors: all.filter((s) => s !== headlineSponsor && s.tier !== 'PARTNER'),
    partners: all.filter((s) => s.tier === 'PARTNER').map((s) => s.name),
  };
}

/** GET /tracks → the names in both languages, for localized(). */
export function toTracks(raw) {
  return { trackNames: raw };
}

/** The month the WHEN calendar flips to (month 1–12) and which of its days are event days. */
function toCalendar(startsAt, endsAt) {
  const start = sofiaDay(startsAt);
  const end = endsAt ? sofiaDay(endsAt) : start;
  const endsLater = end.year !== start.year || end.month !== start.month;
  const lastDay = endsLater ? new Date(start.year, start.month, 0).getDate() : end.day;
  return { year: start.year, month: start.month, firstDay: start.day, lastDay };
}

function sofiaDay(date) {
  const parts = DAY_NUMBERS.formatToParts(date);
  const part = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: part('year'), month: part('month'), day: part('day') };
}

// The location is one line, e.g. "Venue name, street, city": the first part is the venue's name.
// The coordinates belong to the drawn map, so they come from config.js.
function toVenue(location) {
  if (!location) {
    const unset = i18n.t('event.venueTba');
    return { name: null, address: '', full: unset, line: unset.toUpperCase(), coordinates: '' };
  }
  const [name, ...rest] = location.split(',');
  return {
    name: name.trim(),
    address: rest.join(',').trim(),
    full: location,
    line: location,
    coordinates: EVENT.venue.coordinates,
  };
}

// No deadline set means sign-ups are open.
function toSignUp(deadline) {
  if (!deadline) return { isOpen: true, when: i18n.t('event.openNow') };
  if (new Date(deadline) <= new Date()) return { isOpen: false, when: i18n.t('event.closed') };
  const date = formatDate(deadline, { day: 'numeric', month: 'long' }).toUpperCase();
  return { isOpen: true, when: i18n.t('event.openUntil', { date }) };
}
