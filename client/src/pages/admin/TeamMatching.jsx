import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { addTeamMember } from '../../api/adminApi.js';
import { useFocusAfterRemoval } from '../../hooks/useFocusAfterRemoval.js';
import { gradeName, personName, skillName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import Field from '../../ui/Field.jsx';
import Section from '../../ui/Section.jsx';
import Select from '../../ui/Select.jsx';
import TagList from '../../ui/TagList.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { memberCount, showMemberError } from './memberChange.js';
import MoveDeletesTeamDialog from './MoveDeletesTeamDialog.jsx';
import { MAX_TEAM_SIZE } from './teamForm.js';

// AGENTS.md §7 "Teams under 2": incomplete teams (GET /api/admin/teams/incomplete) next to the people without a team,
// so an admin can put each person in a team with a choice and a click.
// incomplete is { teams, teamlessParticipants }; teams are all public teams; onManage(teamId) opens a team's members.
export default function TeamMatching({ incomplete, teams, onManage, onChanged }) {
  const { t } = useTranslation();
  const openTeams = teams.filter((team) => team.members.length < MAX_TEAM_SIZE);
  const teamlessRef = useRef(null);
  const markRemoving = useFocusAfterRemoval(teamlessRef, '.admin__card');
  return (
    <Section title={t('admin.teams.matching')} className="admin__matching">
      <p className="admin__note">{t('admin.teams.matchingText')}</p>
      <div className="admin__matching-columns">
        <div>
          <h3 className="admin__subtitle">{t('admin.teams.incompleteTeams', { count: incomplete.teams.length })}</h3>
          {incomplete.teams.length === 0 && <EmptyState title={t('admin.teams.noIncompleteTeams')} />}
          <ul className="admin__cards">
            {incomplete.teams.map((team) => (
              <IncompleteTeam key={team.id} team={team} onManage={onManage} />
            ))}
          </ul>
        </div>
        <div ref={teamlessRef} tabIndex={-1}>
          <h3 className="admin__subtitle">{t('admin.teams.teamless', { count: incomplete.teamlessParticipants.length })}</h3>
          {incomplete.teamlessParticipants.length === 0 && <EmptyState title={t('admin.teams.noTeamless')} />}
          <ul className="admin__cards">
            {incomplete.teamlessParticipants.map((person) => (
              <TeamlessPerson key={person.id} person={person} teams={openTeams} onChanged={onChanged} markRemoving={markRemoving} />
            ))}
          </ul>
        </div>
      </div>
    </Section>
  );
}

function IncompleteTeam({ team, onManage }) {
  const { t } = useTranslation();
  return (
    <Card as="li" className="admin__card">
      <div className="admin__card-head">
        <h4 className="admin__card-title">{team.name}</h4>
        <Button size="s" variant="outline" onClick={() => onManage(team.id)}>{t('admin.teams.members')}</Button>
      </div>
      <p className="admin__reasons">
        {team.reasons.map((reason) => <Badge key={reason} tone="warning">{t(`admin.teams.reasons.${reason}`)}</Badge>)}
      </p>
      <p className="admin__card-text">{team.members.map((member) => personName(member)).join(', ')}</p>
    </Card>
  );
}

function TeamlessPerson({ person, teams, onChanged, markRemoving }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [teamId, setTeamId] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [move, setMove] = useState(null); // asked by the server: { name, teamName }
  const team = teams.find((option) => option.id === teamId);
  const options = teams.map((option) => ({ value: option.id, label: `${option.name} · ${memberCount(option)}` }));

  async function add(deletesTeam) {
    setIsBusy(true);
    try {
      await addTeamMember(team.id, person.id, deletesTeam);
      showToast(t('admin.teams.added', { name: personName(person), team: team.name }), { tone: 'success' });
      setMove(null);
      onChanged();
    } catch (caught) {
      setIsBusy(false);
      // Someone made a team since the list loaded: the admin decides, knowing which team goes
      if (caught.code === 'move_deletes_team') {
        setMove({ name: personName(person), teamName: caught.fields.teamName });
        return;
      }
      setMove(null);
      showMemberError(showToast, caught, 'move');
      // Another admin deleted the person or the team: the current lists drop them
      if (caught.code === 'not_found') onChanged();
    }
  }

  const details = [person.email, gradeName(person.grade), person.school].filter(Boolean).join(' · ');
  return (
    <Card as="li" className="admin__card">
      <h4 className="admin__card-title">{personName(person)}</h4>
      <p className="admin__card-text">{details}</p>
      {person.skills.length > 0 && <TagList items={person.skills.map(skillName)} label={t('admin.teams.skills')} />}
      <div className="admin__add-member">
        <Field className="admin__add-field" label={t('admin.teams.moveInto')}>
          {/* A chosen team that has filled up since is no longer an option, so the choice starts over */}
          <Select options={options} placeholder={t('admin.teams.chooseTeam')} value={team ? teamId : ''} onChange={(event) => setTeamId(event.target.value)} />
        </Field>
        <Button onClick={(event) => { markRemoving(event.currentTarget); add(false); }} disabled={!team} loading={isBusy && !move}>{t('admin.teams.addMember')}</Button>
      </div>
      <MoveDeletesTeamDialog move={move} loading={isBusy} onConfirm={() => add(true)} onCancel={() => setMove(null)} />
    </Card>
  );
}
