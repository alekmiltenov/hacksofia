import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { createTeam } from '../api/hackathonApi.js';
import SessionLoadError from '../components/SessionLoadError.jsx';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage } from '../i18n/format.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Field from '../ui/Field.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import TextInput from '../ui/TextInput.jsx';
import PageMessage from './PageMessage.jsx';
import './CreateTeamPage.css';

// Team names: 3–40 characters after trimming, unique ignoring case (AGENTS.md §7, POST /api/teams)
const NAME_MIN = 3;
const NAME_MAX = 40;

// /teams/new: a teamless participant with a complete profile creates a team and becomes its leader.
export default function CreateTeamPage() {
  const { t } = useTranslation();
  const { user, isLoading, error } = useSession();
  const [created, setCreated] = useState(null);

  if (isLoading) return <PageMessage>{t('createTeam.loading')}</PageMessage>;
  // Rendered instead of calling navigate(), so someone who left while it was saving stays where they went
  if (created) return <Navigate to={`/teams/${created.id}`} replace />;
  if (!user && error) return <SessionLoadError />;
  return (
    <section className="container section create-team">
      <PageHeader eyebrow={t('createTeam.eyebrow')} title={t('createTeam.title')} description={t('createTeam.description')} />
      <CreateTeamGate onCreated={setCreated} />
    </section>
  );
}

// The form, or why this person can't create a team and where to go instead
function CreateTeamGate({ onCreated }) {
  const { t } = useTranslation();
  const { user, team } = useSession();

  if (!user) return <Button to="/#register">{t('createTeam.signIn')}</Button>;
  if (!user.isProfileComplete) {
    return (
      <Alert tone="warning" title={t('createTeam.incompleteTitle')}>
        {errorMessage('profile_incomplete')}
        <Button variant="ghost" size="s" to="/account">{t('createTeam.completeProfile')}</Button>
      </Alert>
    );
  }
  if (team) {
    return (
      <Alert tone="info" title={errorMessage('already_in_team')}>
        <Button variant="ghost" size="s" to={`/teams/${team.id}`}>{t('createTeam.openTeam', { name: team.name })}</Button>
      </Alert>
    );
  }
  return <CreateTeamForm onCreated={onCreated} />;
}

function CreateTeamForm({ onCreated }) {
  const { t } = useTranslation();
  const { user, refresh, checkSignedInAs } = useSession();
  const [name, setName] = useState('');
  const [error, setError] = useState(null); // an ApiError, or { fields } from the check below
  const [isSaving, setSaving] = useState(false);
  const nameCode = error?.code === 'team_name_taken' ? error.code : error?.fields?.name;

  async function submit(event) {
    event.preventDefault();
    const code = checkName(name);
    if (code) {
      setError({ fields: { name: code } });
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await checkSignedInAs(user.id); // another tab may have switched accounts since this form was shown
      const created = await createTeam(name.trim());
      await refresh();
      onCreated(created);
    } catch (caught) {
      // A lapsed session, another account, an incomplete profile or a team joined meanwhile: the gate then shows the way
      await refresh();
      setError(caught);
      setSaving(false);
    }
  }

  return (
    <Card as="form" shadow className="create-team__form" noValidate onSubmit={submit}>
      {error && !nameCode && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      <Field
        id="create-team-name"
        label={t('createTeam.name')}
        hint={t('createTeam.nameHint', { min: NAME_MIN, max: NAME_MAX })}
        error={nameCode && errorMessage(nameCode)}
        required
      >
        <TextInput name="name" value={name} onChange={(event) => setName(event.target.value)} autoComplete="off" />
      </Field>
      <Button type="submit" shadow loading={isSaving} className="create-team__submit">{t('createTeam.submit')}</Button>
    </Card>
  );
}

// The same codes the backend gives in `fields`. Length counts characters, not UTF-16 units, like the backend.
function checkName(name) {
  const length = [...name.trim()].length;
  if (length === 0) return 'required';
  if (length < NAME_MIN) return 'too_short';
  if (length > NAME_MAX) return 'too_long';
  return null;
}
