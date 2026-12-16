// Converts backend JSON (shapes in server/API.md) into the shapes the UI uses: the session, teams, public profiles,
// sponsors, the leaderboard and the event settings. Mentors (and the time their selection opens), judges,
// tracks and the admin area use the API's shapes as they are.

import { EVENT } from '../config.js';
import { fallbackLang, formatDate, formatDateRange, localized } from '../i18n/format.js';
import i18n from '../i18n/i18n.js';

// `name` may be empty, and `skills`, `role` and `grade` stay as the API sends them: components translate them when they
// render, so they follow the language switch (personName and skillName in i18n/format.js).

/** UI shape: { id, name, role, handle, bio, school, grade, skills[], avatar, lookingForTeam } (avatar: the `v1.` doodle or null) */
export function toPerson(raw) {
  return {
    id: String(raw.id),
    name: raw.name ?? '', // a new account has an empty name until the profile is filled in
    role: raw.skills[0] ?? '', // profiles have no job title, so the first skill stands in for it
    handle: raw.github ?? '',
    bio: raw.bio ?? '',
    school: raw.school ?? '',
    grade: raw.grade ?? '',
    skills: raw.skills,
    avatar: raw.avatar,
    lookingForTeam: raw.lookingForTeam,
  };
}

/**
 * UI shape: { id, name, track, pitch, project, stack[], members[] (each with isLeader, leader first), openRoles[], size,
 * targetSize, mentor }
 * size = how many people the team wants in total (its seats): targetSize if the team set one, else the event's
 * maximum, so a team stays open until it's full. Never below its member count.
 */
export function toTeam(raw) {
  const members = raw.members
    .map((member) => ({ ...toPerson(member), isLeader: member.id === raw.leaderId }))
    .sort((a, b) => b.isLeader - a.isLeader);
  const wanted = raw.targetSize ?? EVENT.teamSize.max;
  return {
    id: String(raw.id),
    name: raw.name,
    track: raw.track, // { id, nameBg, nameEn } or null
    pitch: raw.project.title ?? '',
    project: raw.project, // { title, description, repoUrl, websiteUrl }, each a string or null, for the team tools
    stack: raw.stack,
    members,
    openRoles: raw.openRoles,
    size: Math.min(EVENT.teamSize.max, Math.max(EVENT.teamSize.min, members.length, wanted)),
    targetSize: raw.targetSize, // as the leader set it (2–5), or null, for the team tools
    mentor: raw.mentor, // the API's mentor fields (server/API.md, "Public teams"), or null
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
  if (startsAt) datesText = endsAt ? formatDateRange(startsAt, endsAt) : formatDate(startsAt);
  return {
    dates: datesText.toUpperCase(),
    datesText,
    calendar: startsAt && toCalendar(startsAt, endsAt),
    venue: toVenue(localized(raw, 'location')),
    theme: (localized(raw, 'theme') || i18n.t('event.themeUnset')).toUpperCase(),
    themeRevealed: Boolean(raw.themeRevealed),
    signUp: toSignUp(raw),
    discordUrl: raw.discordUrl || null,
    banner: localized(raw, 'banner') || null,
    bannerLang: fallbackLang(raw, 'banner'),
    leaderboardPublished: Boolean(raw.leaderboardPublished),
    prizeEuros: raw.prizeEuros ?? null, // not shown until the settings are loaded
    isGoogleSignInEnabled: Boolean(raw.isGoogleSignInEnabled),
    termsVersion: raw.termsVersion ?? null,
  };
}

/** GET /sponsors → partners get their own strip, the rest the sponsor strip. The big card is HEADLINE_SPONSOR in config.js. */
export function toSponsors(raw) {
  const all = raw.map((s) => ({ name: s.name, tier: s.tier.toUpperCase(), logo: s.logoUrl, url: s.websiteUrl }));
  return {
    sponsors: all.filter((s) => s.tier !== 'PARTNER'),
    partners: all.filter((s) => s.tier === 'PARTNER'),
  };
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
// isWaiting: an admin keeps sign-ups off, so new people can only leave their email.
function toSignUp({ signUpsOpen, registrationDeadline: deadline }) {
  if (signUpsOpen === false) return { isOpen: false, isWaiting: true, when: i18n.t('event.notOpen') };
  if (!deadline) return { isOpen: true, when: i18n.t('event.openNow') };
  if (new Date(deadline) <= new Date()) return { isOpen: false, when: i18n.t('event.closed') };
  const date = formatDate(deadline, { day: 'numeric', month: 'long' }).toUpperCase();
  return { isOpen: true, when: i18n.t('event.openUntil', { date }) };
}
