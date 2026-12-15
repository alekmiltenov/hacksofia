import { createContext, useContext, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage, localized, personName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import Spinner from '../../ui/Spinner.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { TARGET_SIZES } from './teamForm.js';

// Limits from server/API.md, "PATCH /api/teams/:id"
const MAX_NAME_LENGTH = 40;
const MAX_TITLE_LENGTH = 80;
const MAX_DESCRIPTION_LENGTH = 2000;

/**
 * What the forms and the members dialog choose from, from AdminTeamsPage: { choices: { users, tracks, mentors } or null
 * until loaded, error (kept while a retry loads), isLoading, retry() }.
 */
export const TeamChoices = createContext({ choices: null, error: null, isLoading: false, retry: () => {} });

// AdminResource's Fields: a new team (name + leader) or an existing one (everything else too).
export default function TeamFields({ values, errors, onChange }) {
  const { t } = useTranslation();
  const text = (field) => (event) => onChange(field, event.target.value);
  return (
    <>
      <Field label={t('admin.teams.name')} required error={errors.name}>
        <TextInput value={values.name} maxLength={MAX_NAME_LENGTH} onChange={text('name')} />
      </Field>
      {values.team ? <TeamDetails values={values} errors={errors} text={text} /> : <NewLeader values={values} errors={errors} text={text} />}
    </>
  );
}

function NewLeader({ values, errors, text }) {
  const { t } = useTranslation();
  const { choices } = useContext(TeamChoices);
  if (!choices) return <ChoicesPending />;
  const options = choices.users.filter((user) => !user.teamId).map((user) => ({ value: user.id, label: `${personName(user)} · ${user.email}` }));
  return (
    <Field label={t('admin.teams.leader')} hint={t('admin.teams.newLeaderHint')} required error={errors.leaderId}>
      <Select ref={takeLostFocus} options={options} placeholder={t('admin.teams.choosePerson')} value={values.leaderId} onChange={text('leaderId')} />
    </Field>
  );
}

function TeamDetails({ values, errors, text }) {
  const { t } = useTranslation();
  const leaders = values.team.members.map((member) => ({ value: member.id, label: personName(member) }));
  const sizeOptions = [{ value: '', label: t('admin.teams.noTargetSize') }, ...TARGET_SIZES.map((size) => ({ value: size, label: size }))];
  return (
    <>
      <Field label={t('admin.teams.leader')} hint={t('admin.teams.leaderHint')} error={errors.leaderId}>
        <Select options={leaders} value={values.leaderId} onChange={text('leaderId')} />
      </Field>
      <TrackAndMentor values={values} errors={errors} text={text} />
      <Field label={t('admin.teams.targetSize')} error={errors.targetSize}>
        <Select options={sizeOptions} value={values.targetSize} onChange={text('targetSize')} />
      </Field>
      <Field label={t('admin.teams.stack')} hint={t('admin.teams.listHint')} error={listError(errors, 'stack')}>
        <TextArea value={values.stack} rows={3} onChange={text('stack')} />
      </Field>
      <Field label={t('admin.teams.openRoles')} hint={t('admin.teams.listHint')} error={listError(errors, 'openRoles')}>
        <TextArea value={values.openRoles} rows={3} onChange={text('openRoles')} />
      </Field>
      <Field label={t('admin.teams.projectTitle')} error={errors.projectTitle}>
        <TextInput value={values.projectTitle} maxLength={MAX_TITLE_LENGTH} onChange={text('projectTitle')} />
      </Field>
      <Field label={t('admin.teams.projectDescription')} error={errors.projectDescription}>
        <TextArea value={values.projectDescription} maxLength={MAX_DESCRIPTION_LENGTH} rows={4} onChange={text('projectDescription')} />
      </Field>
      <Field label={t('admin.teams.repoUrl')} hint={t('admin.teams.repoUrlHint')} error={errors.repoUrl}>
        <TextInput type="url" value={values.repoUrl} onChange={text('repoUrl')} />
      </Field>
      <Field label={t('admin.teams.websiteUrl')} error={errors.websiteUrl}>
        <TextInput type="url" value={values.websiteUrl} onChange={text('websiteUrl')} />
      </Field>
    </>
  );
}

// Without the lists the selects would say "No track" and "No mentor" for a team that has both, so they wait for them.
// Unshown fields keep the team's values, and a save sends only what changed.
function TrackAndMentor({ values, errors, text }) {
  const { t } = useTranslation();
  const { choices } = useContext(TeamChoices);
  if (!choices) return <ChoicesPending />;
  const trackOptions = [{ value: '', label: t('admin.teams.noTrack') }, ...choices.tracks.map((track) => ({ value: track.id, label: localized(track, 'name') }))];
  const mentorOptions = [{ value: '', label: t('admin.teams.noMentor') }, ...choices.mentors.map((mentor) => ({ value: mentor.id, label: mentorLabel(t, mentor) }))];
  return (
    <>
      <Field label={t('admin.teams.track')} error={errors.trackId}>
        <Select ref={takeLostFocus} options={trackOptions} value={values.trackId} onChange={text('trackId')} />
      </Field>
      <Field label={t('admin.teams.mentor')} hint={t('admin.teams.mentorHint')} error={errors.mentorId}>
        <Select options={mentorOptions} value={values.mentorId} onChange={text('mentorId')} />
      </Field>
    </>
  );
}

// In place of anything that needs the lists: a spinner, or why they failed with TRY AGAIN
export function ChoicesPending() {
  const { t } = useTranslation();
  const { error, isLoading, retry } = useContext(TeamChoices);
  const retryRef = useRef(null);
  // An effect, not a callback ref: a question closing in the same render has to let go of the page first
  useEffect(() => takeLostFocus(retryRef.current), [error]);
  if (!error) return <Spinner label={t('common.loading')} />;
  // The button stays, busy, while the retry loads, so the focus on it stays too
  const button = <Button ref={retryRef} variant="outline" size="s" loading={isLoading} onClick={retry}>{t('common.retry')}</Button>;
  // The reason goes while TRY AGAIN loads: a new failure adds it back, so screen readers announce that one too
  return (
    <ErrorState title={t('admin.teams.choicesFailed')} action={button}>
      {!isLoading && errorMessage(error.code)}
    </ErrorState>
  );
}

// A failed or retried load swaps controls out from under the keyboard. In a dialog, focus left on the page would also
// stop Esc working, so what appears takes it over.
function takeLostFocus(element) {
  if (document.activeElement === document.body && element?.closest('[role="dialog"]')) element.focus();
}

// "Ana Petrova · hidden · 1/1 teams": admins may pick any mentor, so the label shows who is hidden or full
function mentorLabel(t, mentor) {
  const spots = t('admin.teams.mentorTeams', { used: mentor.teamCount, max: mentor.maxTeams });
  return [mentor.name, !mentor.isVisible && t('admin.teams.hidden'), spots].filter(Boolean).join(' · ');
}

// A list's error comes as `stack` for the whole list or `stack.2` for one item
function listError(errors, field) {
  const key = Object.keys(errors).find((name) => name === field || name.startsWith(`${field}.`));
  return key && errors[key];
}
