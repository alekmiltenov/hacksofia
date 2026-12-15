// The team tools' backend calls (server/API.md: "Team writes", "Invitations", "Join requests"). Errors are ApiErrors
// from client.js. Only members and leaders use these, and without a backend nobody is signed in, so there's no mock.

import { request } from './client.js';
import { toPerson, toTeam } from './adapters.js';

const team = (teamId) => `/teams/${encodeURIComponent(teamId)}`;
const joinRequest = (requestId) => `/join-requests/${encodeURIComponent(requestId)}`;
const invitation = (invitationId) => `/invitations/${encodeURIComponent(invitationId)}`;

/** fields: any of projectTitle, projectDescription, repoUrl, websiteUrl, stack, openRoles (and the leader's fields) */
export async function updateTeam(teamId, fields) {
  return toTeam((await request(team(teamId), { method: 'PATCH', body: fields })).team);
}

export async function leaveTeam(teamId) {
  await request(`${team(teamId)}/leave`, { method: 'POST' });
}

/** Pending requests, oldest first: [{ id, createdAt, user }] with `user` a toPerson person. */
export async function listJoinRequests(teamId) {
  const { joinRequests } = await request(`${team(teamId)}/join-requests`);
  return joinRequests.map((item) => ({ ...item, user: toPerson(item.user) }));
}

/** answer: 'accept' | 'decline' */
export async function answerJoinRequest(requestId, answer) {
  await request(`${joinRequest(requestId)}/${answer}`, { method: 'POST' });
}

/** Pending invitations, oldest first: [{ id, createdAt, user }] with `user` a toPerson person. */
export async function listInvitations(teamId) {
  const { invitations } = await request(`${team(teamId)}/invitations`);
  return invitations.map((item) => ({ ...item, user: toPerson(item.user) }));
}

export async function invite(teamId, userId) {
  await request(`${team(teamId)}/invitations`, { method: 'POST', body: { userId } });
}

export async function cancelInvitation(invitationId) {
  await request(`${invitation(invitationId)}/cancel`, { method: 'POST' });
}

/** People without a team, as toPerson people. */
export async function listTeamlessPeople() {
  return (await request('/people?lookingForTeam=true')).people.map(toPerson);
}

// The leader's tools (server/API.md, "Team writes"; mentors from "Public mentors")

export async function deleteTeam(teamId) {
  await request(team(teamId), { method: 'DELETE' });
}

export async function removeMember(teamId, userId) {
  await request(`${team(teamId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE' });
}

export async function handOver(teamId, userId) {
  await request(`${team(teamId)}/leader`, { method: 'POST', body: { userId } });
}

export async function resetInviteLink(teamId) {
  await request(`${team(teamId)}/invite-link/reset`, { method: 'POST' });
}

export async function pickMentor(teamId, mentorId) {
  await request(`${team(teamId)}/mentor`, { method: 'POST', body: { mentorId } });
}

/** Visible mentors by name, as the API sends them: { id, name, company, expertiseBg, expertiseEn, contact, freeSpots, … } */
export async function listMentors() {
  return (await request('/mentors')).mentors;
}
