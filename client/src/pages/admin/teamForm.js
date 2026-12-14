// The admin team form: an API team ⇄ the form's values, and the values → a PATCH body with only what changed.
// Field rules: server/API.md, "Admin team management" (the same as PATCH /api/teams/:id).

export const MAX_TEAM_SIZE = 5; // AGENTS.md §7
export const TARGET_SIZES = ['2', '3', '4', '5'];
const PROJECT_FIELDS = ['projectTitle', 'projectDescription', 'repoUrl', 'websiteUrl'];
const LIST_FIELDS = ['stack', 'openRoles'];
// A form value of '' means "none", which the API takes as null
const NULLABLE_FIELDS = ['trackId', 'mentorId', 'targetSize', ...PROJECT_FIELDS];

// A new team only needs a name and a teamless leader
const NEW_TEAM = { name: '', leaderId: '' };

export function toTeamForm(team) {
  if (!team) return NEW_TEAM;
  return {
    team, // kept for the leader choice (its members); never sent
    name: team.name,
    leaderId: team.leaderId,
    trackId: team.track?.id ?? '',
    mentorId: team.mentor?.id ?? '',
    targetSize: team.targetSize ? String(team.targetSize) : '',
    stack: team.stack.join('\n'),
    openRoles: team.openRoles.join('\n'),
    projectTitle: team.project.title ?? '',
    projectDescription: team.project.description ?? '',
    repoUrl: team.project.repoUrl ?? '',
    websiteUrl: team.project.websiteUrl ?? '',
  };
}

/** The PATCH body: only the fields that differ from the team's current values (empty when nothing changed). */
export function toTeamPatch(values) {
  const before = toTeamForm(values.team);
  const changed = Object.keys(before).filter((field) => field !== 'team' && normalize(field, values[field]) !== before[field]);
  return Object.fromEntries(changed.map((field) => [field, toApiValue(field, values[field])]));
}

/** One item per line, because an item may contain a comma: "React\n Node.js, Express \n\n" → ['React', 'Node.js, Express'] */
export function splitLines(text) {
  return text.split('\n').map((item) => item.trim()).filter(Boolean);
}

/** The project fields a team has filled in; the website is optional, so it doesn't count. */
export function filledProjectCount(team) {
  return [team.project.title, team.project.description, team.project.repoUrl].filter(Boolean).length;
}

// The text as toTeamForm would show it, so a stray blank line or space doesn't count as a change
function normalize(field, value) {
  return LIST_FIELDS.includes(field) ? splitLines(value).join('\n') : value.trim();
}

function toApiValue(field, value) {
  if (LIST_FIELDS.includes(field)) return splitLines(value);
  const text = value.trim();
  if (NULLABLE_FIELDS.includes(field) && text === '') return null;
  return field === 'targetSize' ? Number(text) : text;
}
