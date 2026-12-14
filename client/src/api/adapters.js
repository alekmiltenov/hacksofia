// Converts backend JSON (shapes in server/API.md) into the shapes the UI uses, and form data into request bodies.
// The example data in mockApi.js still uses the prototype's names (pitch, displayRole, handle, teamId, track as text),
// so each field falls back to those. No component reads backend JSON directly.

import { EVENT } from '../config.js';

const pick = (obj, ...keys) => keys.map((k) => obj?.[k]).find((v) => v !== undefined && v !== null);

// `name` may be empty, and `skills`, `role` and `grade` stay as the API sends them: components translate them when they
// render, so they follow the language switch (personName and skillName in i18n/format.js).

/** UI shape: { id, name, role, handle, bio, school, grade, skills[], lookingForTeam } */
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
    lookingForTeam: raw.lookingForTeam ?? !raw.teamId,
  };
}

/**
 * UI shape: { id, name, track, pitch, stack[], members[] (each with isLeader, leader first), openRoles[], size }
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
    stack: raw.stack ?? [],
    members,
    openRoles,
    size: Math.min(EVENT.teamSize.max, Math.max(EVENT.teamSize.min, members.length, wanted)),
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
const SOFIA = { timeZone: 'Europe/Sofia' };
const FULL_DATE = new Intl.DateTimeFormat('en-GB', { ...SOFIA, day: 'numeric', month: 'long', year: 'numeric' });
const DAY_MONTH = new Intl.DateTimeFormat('en-GB', { ...SOFIA, day: 'numeric', month: 'long' });
const MONTH_NUMBERS = new Intl.DateTimeFormat('en-GB', { ...SOFIA, month: 'numeric', year: 'numeric' });

/**
 * GET /settings → what the site shows about the event. Bulgarian first, English as the fallback.
 * Anything an admin hasn't set becomes a placeholder: never guess an event fact.
 */
export function toEventSettings(raw) {
  const startsAt = raw.startsAt ? new Date(raw.startsAt) : null;
  const endsAt = raw.endsAt ? new Date(raw.endsAt) : null;
  let datesText = null; // the dates as written in a sentence
  if (startsAt) datesText = endsAt ? FULL_DATE.formatRange(startsAt, endsAt) : FULL_DATE.format(startsAt);
  return {
    dates: datesText?.toUpperCase() ?? 'DATE TBA',
    datesText: datesText ?? 'Date TBA',
    calendar: startsAt && toCalendarMonth(startsAt),
    venue: toVenue(raw.locationBg || raw.locationEn),
    theme: (raw.themeBg || raw.themeEn || 'to be revealed').toUpperCase(),
    themeRevealed: Boolean(raw.themeRevealed),
    signUp: toSignUp(raw.registrationDeadline),
    discordUrl: raw.discordUrl || null,
    banner: raw.bannerBg || raw.bannerEn || null,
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

/** GET /tracks → the names in Bulgarian (`tracks`), and in both languages for localized() (`trackNames`). */
export function toTracks(raw) {
  return { tracks: raw.map((track) => track.nameBg || track.nameEn), trackNames: raw };
}

/** The month the WHEN calendar flips to: { year, month: 1–12 } */
function toCalendarMonth(date) {
  const parts = MONTH_NUMBERS.formatToParts(date);
  const part = (type) => Number(parts.find((p) => p.type === type).value);
  return { year: part('year'), month: part('month') };
}

// The location is one line, e.g. "Venue name, street, city": the first part is the venue's name.
// The coordinates belong to the drawn map, so they come from config.js.
function toVenue(location) {
  if (!location) {
    return { name: null, address: '', full: 'Venue to be announced', line: 'VENUE TO BE ANNOUNCED', coordinates: '' };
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
  if (!deadline) return { isOpen: true, when: 'OPEN NOW' };
  if (new Date(deadline) <= new Date()) return { isOpen: false, when: 'CLOSED' };
  return { isOpen: true, when: `OPEN UNTIL ${DAY_MONTH.format(new Date(deadline)).toUpperCase()}` };
}
