import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createTeam, deleteTeam, getIncompleteTeams, listTeams, listTracks, listUsers, mentorsApi, updateTeam } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, localized, personName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import AdminResource from './AdminResource.jsx';
import { memberCount } from './memberChange.js';
import TeamFields, { ChoicesPending, TeamChoices } from './TeamFields.jsx';
import TeamMatching from './TeamMatching.jsx';
import TeamMembersDialog from './TeamMembersDialog.jsx';
import { filledProjectCount, toTeamForm, toTeamPatch } from './teamForm.js';

const PROJECT_FIELD_COUNT = 3; // title, description, repo; the website is optional

export default function AdminTeamsPage() {
  const { t } = useTranslation();
  // One set of requests feeds the table, the members dialog and the matching view, and every change replaces all of it.
  const [request, setRequest] = useState(startLoading);
  const { data: choices, error, loading: isLoading } = useApi(() => loadChoices(request), [request]);
  // useApi drops the error as soon as a retry starts; it's kept until the retry ends, and TRY AGAIN with it
  const [choicesError, setChoicesError] = useState(null);
  if (!isLoading && error !== choicesError) setChoicesError(error);
  // The team whose members dialog is open. A failed reload empties the lists, and the dialog stays open to say so.
  const [managed, setManaged] = useState(null);
  const managing = choices ? choices.teams.find((team) => team.id === managed?.id) : managed;
  // Another admin deleted the team: its dialog closes for good, rather than coming back after a failed reload.
  // While the lists reload, a team missing from them can also be a new one.
  if (!isLoading && managed && !managing) setManaged(null);
  const reloadAll = () => setRequest(startLoading());
  // AdminResource reloads its list whenever `load` changes
  const loadTeams = useCallback(() => request.teams, [request]);
  // A not_found also leaves the lists outside AdminResource out of date
  const reloadIfNotFound = (error) => {
    if (error.code === 'not_found') reloadAll();
    throw error;
  };

  const texts = {
    title: t('admin.teams.title'),
    description: t('admin.teams.description'),
    caption: t('admin.teams.caption'),
    add: t('admin.teams.new'),
    addTitle: t('admin.teams.addTitle'),
    editTitle: t('admin.teams.editTitle'),
    deleteTitle: t('admin.teams.deleteTitle'),
    deleteText: (team) => t('admin.teams.deleteText', { name: team.name, count: team.members.length }),
    empty: t('admin.teams.empty'),
  };
  const columns = [
    { key: 'name', label: t('admin.teams.name'), sortable: true },
    { key: 'leader', label: t('admin.teams.leader'), sortable: true, sortValue: leaderName, render: leaderName },
    {
      key: 'members',
      label: t('admin.teams.members'),
      sortable: true,
      sortValue: (team) => team.members.length,
      render: (team) => (
        <span className="admin__row-actions admin__row-actions--start">
          {memberCount(team)}
          <Button size="s" variant="outline" onClick={() => setManaged(team)}>{t('admin.teams.manage')}</Button>
        </span>
      ),
    },
    { key: 'track', label: t('admin.teams.track'), sortable: true, sortValue: trackName, render: (team) => trackName(team) || '—' },
    { key: 'mentor', label: t('admin.teams.mentor'), sortable: true, sortValue: (team) => team.mentor?.name, render: (team) => team.mentor?.name ?? '—' },
    { key: 'project', label: t('admin.teams.project'), sortable: true, sortValue: filledProjectCount, render: (team) => <ProjectBadge team={team} /> },
  ];

  return (
    <TeamChoices.Provider value={{ choices, error: choicesError, isLoading, retry: reloadAll }}>
      <AdminResource
        texts={texts}
        load={loadTeams}
        columns={columns}
        searchText={(team) => [team.name, ...team.members.map((member) => member.name)].join(' ')}
        toForm={toTeamForm}
        Fields={TeamFields}
        save={(values, team) => saveTeam(values, team).then(reloadAll, reloadIfNotFound)}
        remove={(team) => deleteTeam(team.id).then(reloadAll, reloadIfNotFound)}
        errorText={(error) => (error.code === 'mentor_full' ? t('admin.teams.fix.mentor_full') : errorMessage(error.code))}
      />
      {!choices && <ChoicesPending />}
      {choices && (
        <TeamMatching
          incomplete={choices.incomplete}
          teams={choices.teams}
          onManage={(id) => setManaged(choices.teams.find((team) => team.id === id))}
          onChanged={reloadAll}
        />
      )}
      {managing && <TeamMembersDialog team={managing} onChanged={reloadAll} onClose={() => setManaged(null)} />}
    </TeamChoices.Provider>
  );
}

function ProjectBadge({ team }) {
  const { t } = useTranslation();
  const count = filledProjectCount(team);
  const label = t('admin.teams.projectFilled', { filled: count, total: PROJECT_FIELD_COUNT });
  return <Badge tone={count === PROJECT_FIELD_COUNT ? 'success' : 'warning'}>{label}</Badge>;
}

// The table only waits for the teams, so a failed ancillary list doesn't hide it
function startLoading() {
  const request = { teams: listTeams(), rest: Promise.all([listUsers(), listTracks(), mentorsApi.list(), getIncompleteTeams()]) };
  // The table and loadChoices pick these up in effects, after a failure may already have happened
  request.teams.catch(() => {});
  request.rest.catch(() => {});
  return request;
}

// Everything the forms, the members dialog and the matching view choose from
async function loadChoices(request) {
  const [teams, [users, tracks, mentors, incomplete]] = await Promise.all([request.teams, request.rest]);
  return { teams, users, tracks, mentors, incomplete };
}

async function saveTeam(values, team) {
  if (!team) return createTeam({ name: values.name, leaderId: values.leaderId });
  const patch = toTeamPatch(values);
  // The API needs at least one field; with nothing changed there's nothing to save
  if (Object.keys(patch).length > 0) await updateTeam(team.id, patch);
}

function leaderName(team) {
  const leader = team.members.find((member) => member.id === team.leaderId);
  return leader ? personName(leader) : '';
}

function trackName(team) {
  return team.track ? localized(team.track, 'name') : '';
}
