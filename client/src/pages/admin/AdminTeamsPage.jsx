import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createTeam, deleteTeam, getIncompleteTeams, listTeams, listTracks, listUsers, mentorsApi, updateTeam } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, localized, personName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import AdminResource from './AdminResource.jsx';
import { memberCount } from './memberChange.js';
import TeamFields, { TeamChoices } from './TeamFields.jsx';
import TeamMatching from './TeamMatching.jsx';
import TeamMembersDialog from './TeamMembersDialog.jsx';
import { filledProjectCount, toTeamForm, toTeamPatch } from './teamForm.js';

const PROJECT_FIELD_COUNT = 3; // title, description, repo; the website is optional

export default function AdminTeamsPage() {
  const { t } = useTranslation();
  // Bumped after every member change, which happens outside AdminResource's own dialogs: everything reloads.
  const [version, setVersion] = useState(0);
  const { data: choices, error: choicesError } = useApi(loadChoices, [version]);
  const [managingId, setManagingId] = useState(null);
  const managing = choices?.teams.find((team) => team.id === managingId);
  const reloadAll = () => setVersion((old) => old + 1);
  // AdminResource reloads its list whenever `load` changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const loadTeams = useCallback(() => listTeams(), [version]);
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
          <Button size="s" variant="outline" onClick={() => setManagingId(team.id)}>{t('admin.teams.manage')}</Button>
        </span>
      ),
    },
    { key: 'track', label: t('admin.teams.track'), sortable: true, sortValue: trackName, render: (team) => trackName(team) || '—' },
    { key: 'mentor', label: t('admin.teams.mentor'), sortable: true, sortValue: (team) => team.mentor?.name, render: (team) => team.mentor?.name ?? '—' },
    { key: 'project', label: t('admin.teams.project'), sortable: true, sortValue: filledProjectCount, render: (team) => <ProjectBadge team={team} /> },
  ];

  return (
    <TeamChoices.Provider value={{ choices, error: choicesError, retry: reloadAll }}>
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
      {choicesError && (
        <ErrorState title={t('admin.teams.choicesFailed')} retryLabel={t('admin.retry')} onRetry={reloadAll}>
          {errorMessage(choicesError.code)}
        </ErrorState>
      )}
      {!choices && !choicesError && <Spinner label={t('admin.loading')} />}
      {choices && <TeamMatching incomplete={choices.incomplete} teams={choices.teams} onManage={setManagingId} onChanged={reloadAll} />}
      {managing && <TeamMembersDialog team={managing} users={choices.users} onChanged={reloadAll} onClose={() => setManagingId(null)} />}
    </TeamChoices.Provider>
  );
}

function ProjectBadge({ team }) {
  const { t } = useTranslation();
  const count = filledProjectCount(team);
  const label = t('admin.teams.projectFilled', { filled: count, total: PROJECT_FIELD_COUNT });
  return <Badge tone={count === PROJECT_FIELD_COUNT ? 'success' : 'warning'}>{label}</Badge>;
}

// Everything the forms, the members dialog and the matching view choose from
async function loadChoices() {
  const [teams, users, tracks, mentors, incomplete] = await Promise.all([listTeams(), listUsers(), listTracks(), mentorsApi.list(), getIncompleteTeams()]);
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
