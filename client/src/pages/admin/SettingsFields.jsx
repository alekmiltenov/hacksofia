import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import Button from '../../ui/Button.jsx';
import Checkbox from '../../ui/Checkbox.jsx';
import Field from '../../ui/Field.jsx';
import Section from '../../ui/Section.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { DATE_FIELDS } from './settingsForm.js';
import './AdminSettings.css';

const MAX_LOCATION_LENGTH = 200; // server/API.md, admin settings
const MAX_THEME_LENGTH = 100;
const MAX_BANNER_LENGTH = 300;

export const fieldId = (field) => `settings-${field}`;

/** The inputs for every setting. `errors` is { field: message }. */
export default function SettingsFields({ values, errors, onChange }) {
  const { t } = useTranslation();
  const props = (field) => ({ id: fieldId(field), label: t(`admin.settings.fields.${field}`), error: errors[field] });
  const input = (field, inputProps) => (
    <TextInput name={field} value={values[field]} onChange={(event) => onChange(field, event.target.value)} {...inputProps} />
  );
  const checkbox = (field) => (
    <Checkbox
      id={fieldId(field)}
      name={field}
      label={t(`admin.settings.fields.${field}`)}
      hint={t(`admin.settings.hints.${field}`)}
      checked={values[field]}
      onChange={(event) => onChange(field, event.target.checked)}
    />
  );

  return (
    <>
      <Section title={t('admin.settings.dates')}>
        <div className="admin-settings__grid">
          {DATE_FIELDS.map((field) => (
            <DateField key={field} {...props(field)} hint={t(`admin.settings.hints.${field}`)} name={field} value={values[field]} onChange={onChange} />
          ))}
        </div>
      </Section>
      <Section title={t('admin.settings.place')}>
        <div className="admin-settings__grid">
          <Field {...props('locationBg')} hint={t('admin.settings.hints.location')}>{input('locationBg', { maxLength: MAX_LOCATION_LENGTH })}</Field>
          <Field {...props('locationEn')}>{input('locationEn', { maxLength: MAX_LOCATION_LENGTH })}</Field>
          <Field {...props('discordUrl')} hint={t('admin.settings.hints.discordUrl')}>{input('discordUrl', { type: 'url' })}</Field>
        </div>
      </Section>
      <Section title={t('admin.settings.theme')}>
        <div className="admin-settings__grid">
          <Field {...props('themeBg')}>{input('themeBg', { maxLength: MAX_THEME_LENGTH })}</Field>
          <Field {...props('themeEn')}>{input('themeEn', { maxLength: MAX_THEME_LENGTH })}</Field>
        </div>
        {checkbox('themeRevealed')}
      </Section>
      <Section title={t('admin.settings.banner')}>
        <div className="admin-settings__grid">
          <Field {...props('bannerBg')} hint={t('admin.settings.hints.banner')}>{input('bannerBg', { maxLength: MAX_BANNER_LENGTH })}</Field>
          <Field {...props('bannerEn')}>{input('bannerEn', { maxLength: MAX_BANNER_LENGTH })}</Field>
        </div>
      </Section>
      <Section title={t('admin.settings.prize')}>
        <Field {...props('prizeEuros')} hint={t('admin.settings.hints.prizeEuros')}>{input('prizeEuros', { inputMode: 'numeric' })}</Field>
      </Section>
      <Section title={t('admin.settings.leaderboard')}>{checkbox('leaderboardPublished')}</Section>
    </>
  );
}

// Not every browser's date picker can empty itself, so there's a button for it
function DateField({ name, value, onChange, ...field }) {
  const { t } = useTranslation();
  const inputRef = useRef(null);

  function clear() {
    onChange(name, '');
    // The button goes away with the value, which would drop keyboard focus to the top of the page
    inputRef.current.focus();
  }

  return (
    <Field {...field}>
      <div className="admin-settings__date">
        {/* max: without it Chrome takes six digits for the year, and typing on puts the hour in it */}
        <TextInput ref={inputRef} type="datetime-local" max="9999-12-31T23:59" name={name} value={value} onChange={(event) => onChange(name, event.target.value)} />
        {value && (
          <Button variant="ghost" size="s" aria-label={t('admin.settings.clearField', { field: field.label })} onClick={clear}>
            {t('admin.settings.clear')}
          </Button>
        )}
      </div>
    </Field>
  );
}
