import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateTeam } from '../../api/teamApi.js';
import { errorMessage } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import Field from '../../ui/Field.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The rules are the backend's (server/API.md, PATCH /api/teams/:id); its field errors show next to the inputs.
const HINTS = { projectTitle: 80, projectDescription: 2000, stack: 10, openRoles: 5 };

// Any member edits the project, the stack and the open roles.
export default function ProjectForm({ team, onSaved }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [form, setForm] = useState(() => toForm(team));
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const fieldErrors = toFieldErrors(error);
  const props = (field) => ({
    id: `team-${field}`,
    label: t(`teamTools.project.fields.${field}`),
    hint: t(`teamTools.project.hints.${field}`, { max: HINTS[field] }),
    error: fieldErrors[field] && errorMessage(fieldErrors[field]),
  });
  const inputProps = (field) => ({ name: field, value: form[field], onChange: (event) => setForm({ ...form, [field]: event.target.value }) });

  async function save(event) {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      await updateTeam(team.id, toBody(form));
      showToast(t('teamTools.project.saved'), { tone: 'success' });
      await onSaved();
    } catch (caught) {
      setError(caught);
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="team-tools__form" noValidate onSubmit={save}>
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      <div className="team-tools__grid">
        <Field {...props('projectTitle')}><TextInput {...inputProps('projectTitle')} /></Field>
        <Field {...props('repoUrl')}><TextInput type="url" {...inputProps('repoUrl')} spellCheck={false} /></Field>
        <Field {...props('websiteUrl')}><TextInput type="url" {...inputProps('websiteUrl')} spellCheck={false} /></Field>
        <Field {...props('stack')}><TextInput {...inputProps('stack')} /></Field>
        <Field {...props('openRoles')}><TextInput {...inputProps('openRoles')} /></Field>
      </div>
      <Field {...props('projectDescription')}><TextArea rows={5} {...inputProps('projectDescription')} /></Field>
      <div><Button type="submit" loading={isSaving}>{t('teamTools.project.save')}</Button></div>
    </form>
  );
}

function toForm(team) {
  const project = team.project ?? {};
  return {
    projectTitle: project.title ?? '',
    projectDescription: project.description ?? '',
    repoUrl: project.repoUrl ?? '',
    websiteUrl: project.websiteUrl ?? '',
    stack: team.stack.join(', '),
    openRoles: team.openRoles.join(', '),
  };
}

// The API rejects empty text, so an empty project field clears it with null; lists are typed comma-separated
function toBody(form) {
  const text = (value) => value.trim() || null;
  const list = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);
  return {
    projectTitle: text(form.projectTitle),
    projectDescription: text(form.projectDescription),
    repoUrl: text(form.repoUrl),
    websiteUrl: text(form.websiteUrl),
    stack: list(form.stack),
    openRoles: list(form.openRoles),
  };
}

// An error on one list item ("stack.2") belongs to the whole input
function toFieldErrors(error) {
  return Object.fromEntries(Object.entries(error?.fields ?? {}).map(([path, code]) => [path.split('.')[0], code]));
}
