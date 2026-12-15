import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getTracks } from '../../api/hackathonApi.js';
import { updateTeam } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, localized } from '../../i18n/format.js';
import { keepTyped } from '../../utils/keepTyped.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useTeamAction } from './useTeamAction.js';

// targetSize is 2–5 (server/API.md, PATCH /api/teams/:id)
const SIZES = ['2', '3', '4', '5'];
// Errors about what was typed; the rest are shown by reloading the team
const FORM_ERRORS = ['validation_failed', 'team_name_taken'];

// The leader renames the team and sets its track and target size. Only the changed fields are sent.
export default function TeamSettings({ team, onSaved }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { send, reloadAfterError } = useTeamAction(onSaved);
  const { data: tracks } = useApi(getTracks, []);
  const [saved, setSaved] = useState(() => toForm(team)); // what the server has
  const [form, setForm] = useState(saved);
  const [error, setError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const changes = Object.fromEntries(Object.entries(form).filter(([field, value]) => value !== saved[field]));
  const hasChanges = Object.keys(changes).length > 0;
  const fieldErrors = error?.fields ?? {};
  const nameError = error?.code === 'team_name_taken' ? error.code : fieldErrors.name;
  const fieldError = (code) => code && errorMessage(code);
  const inputProps = (field) => ({ name: field, value: form[field], onChange: (event) => setForm({ ...form, [field]: event.target.value }) });

  async function save(event) {
    event.preventDefault();
    setError(null);
    // The button stays enabled without changes, so focus isn't lost after a save
    if (!hasChanges) {
      showToast(t('teamTools.settings.unchanged'));
      return;
    }
    setIsSaving(true);
    const submitted = form;
    try {
      const next = toForm(await send(() => updateTeam(team.id, toBody(changes))));
      setSaved(next);
      setForm((current) => keepTyped(current, submitted, next));
      showToast(t('teamTools.settings.saved'), { tone: 'success' });
      await onSaved();
    } catch (caught) {
      if (FORM_ERRORS.includes(caught.code)) setError(caught);
      else await reloadAfterError(caught);
    } finally {
      setIsSaving(false);
    }
  }

  const trackOptions = (tracks ?? []).map((track) => ({ value: track.id, label: localized(track, 'name') }));
  const sizeOptions = SIZES.map((size) => ({ value: size, label: size }));
  return (
    <form className="team-tools__form" noValidate onSubmit={save}>
      <div className="team-tools__grid">
        <Field id="team-name" label={t('teamTools.settings.name')} hint={t('teamTools.settings.nameHint')} error={fieldError(nameError)}>
          <TextInput {...inputProps('name')} />
        </Field>
        {trackOptions.length > 0 && (
          <Field id="team-track" label={t('teamTools.settings.track')} error={fieldError(fieldErrors.trackId)}>
            <Select {...inputProps('trackId')} options={[{ value: '', label: t('teamTools.settings.noTrack') }, ...trackOptions]} />
          </Field>
        )}
        <Field id="team-size" label={t('teamTools.settings.size')} hint={t('teamTools.settings.sizeHint')} error={fieldError(fieldErrors.targetSize)}>
          <Select {...inputProps('targetSize')} options={[{ value: '', label: t('teamTools.settings.noSize') }, ...sizeOptions]} />
        </Field>
      </div>
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      <div><Button type="submit" loading={isSaving}>{t('teamTools.settings.save')}</Button></div>
    </form>
  );
}

function toForm(team) {
  return { name: team.name, trackId: team.track?.id ?? '', targetSize: team.targetSize ? String(team.targetSize) : '' };
}

// An empty choice clears the track or the size with null
function toBody(changes) {
  const body = {};
  if ('name' in changes) body.name = changes.name.trim();
  if ('trackId' in changes) body.trackId = changes.trackId || null;
  if ('targetSize' in changes) body.targetSize = changes.targetSize ? Number(changes.targetSize) : null;
  return body;
}
