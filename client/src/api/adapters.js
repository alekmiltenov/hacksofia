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
  let dates = 'DATE TBA';
  if (startsAt) dates = (endsAt ? FULL_DATE.formatRange(startsAt, endsAt) : FULL_DATE.format(startsAt)).toUpperCase();
  return {
    dates,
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

/** GET /tracks → track names. */
export function toTracks(raw) {
  return { tracks: raw.map((track) => track.nameBg || track.nameEn) };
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
  if (!location) return { name: null, address: '', line: 'VENUE TO BE ANNOUNCED', coordinates: '' };
  const [name, ...rest] = location.split(',');
  return { name: name.trim(), address: rest.join(',').trim(), line: location, coordinates: EVENT.venue.coordinates };
}

// No deadline set means sign-ups are open.
function toSignUp(deadline) {
  if (!deadline) return { isOpen: true, when: 'OPEN NOW' };
  if (new Date(deadline) <= new Date()) return { isOpen: false, when: 'CLOSED' };
  return { isOpen: true, when: `OPEN UNTIL ${DAY_MONTH.format(new Date(deadline)).toUpperCase()}` };
}
