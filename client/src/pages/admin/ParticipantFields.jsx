import { useTranslation } from 'react-i18next';
import { useSession } from '../../hooks/useSession.jsx';
import { formatDate, skillName } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import Select from '../../ui/Select.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { countCharacters, gradeOptions, LIMITS, SKILLS, TSHIRT_SIZES } from '../account/profile.js';
import { isEmailChanged } from './participant.js';

// Each language is named in itself, like on the account page
const LANGUAGES = [
  { value: 'bg', label: 'Български' },
  { value: 'en', label: 'English' },
];

// The edit form for one participant (AdminParticipantsPage): every profile field with the account page's rules and
// words, plus the email, the language and removing the drawing. `errors` are messages keyed by API field.
export default function ParticipantFields({ values, errors, onChange }) {
  const { t } = useTranslation();
  const label = (field) => t(`account.profile.fields.${field}`);
  const update = (field) => (event) => onChange(field, event.target.value);
  const countHint = (field) => t('account.profile.countHint', { count: countCharacters(values[field]), max: LIMITS[field][1] });

  return (
    <>
      <h3 className="admin-participants__group">{t('admin.participants.publicTitle')}</h3>
      <Field label={label('name')} hint={t('account.profile.lengthHint', { min: 2, max: LIMITS.name[1] })} required error={errors.name}>
        <TextInput value={values.name} onChange={update('name')} autoComplete="off" />
      </Field>
      <Field label={label('school')} hint={t('account.profile.lengthHint', { min: 2, max: LIMITS.school[1] })} required error={errors.school}>
        <TextInput value={values.school} onChange={update('school')} autoComplete="off" />
      </Field>
      <Field label={label('grade')} required error={errors.grade}>
        <Select options={gradeOptions()} placeholder={t('account.profile.gradePlaceholder')} value={values.grade} onChange={update('grade')} />
      </Field>
      <Field label={label('skills')} hint={t('account.profile.skillsHint')} required group requiredLabel={t('account.profile.required')} error={errors.skills}>
        <ChipSelect
          name="skills"
          options={SKILLS.map((skill) => ({ value: skill, label: skillName(skill) }))}
          value={values.skills}
          onChange={(skills) => onChange('skills', skills)}
        />
      </Field>
      <Field label={label('github')} hint={t('account.profile.githubHint')} error={errors.github}>
        <TextInput value={values.github} onChange={update('github')} autoComplete="off" spellCheck={false} />
      </Field>
      <Field label={t('admin.participants.bio')} hint={countHint('bio')} error={errors.bio}>
        <TextArea rows={3} value={values.bio} onChange={update('bio')} />
      </Field>
      <DrawingField values={values} error={errors.avatar} onChange={onChange} />

      <h3 className="admin-participants__group">
        <Badge tone="outline">{t('account.profile.privateBadge')}</Badge>
        {t('admin.participants.privateTitle')}
      </h3>
      <EmailField values={values} error={errors.email} onChange={onChange} />
      <Field label={label('phone')} hint={t('account.profile.phoneHint')} required error={errors.phone}>
        <TextInput type="tel" value={values.phone} onChange={update('phone')} autoComplete="off" />
      </Field>
      <Field label={label('tshirtSize')} required group error={errors.tshirtSize}>
        <RadioGroup
          name="tshirtSize"
          options={TSHIRT_SIZES.map((size) => ({ value: size, label: size }))}
          value={values.tshirtSize}
          onChange={(size) => onChange('tshirtSize', size)}
        />
      </Field>
      <Field label={label('allergies')} hint={countHint('allergies')} error={errors.allergies}>
        <TextArea rows={2} value={values.allergies} onChange={update('allergies')} />
      </Field>
      <ConsentLines user={values.user} />
      <Field label={t('admin.participants.locale')} hint={t('admin.participants.localeHint')} group error={errors.locale}>
        <RadioGroup
          name="locale"
          options={LANGUAGES}
          value={values.locale}
          onChange={(locale) => onChange('locale', locale)}
        />
      </Field>
    </>
  );
}

// Only the person can agree, so this is read-only.
function ConsentLines({ user }) {
  const { t } = useTranslation();
  return (
    <>
      {user.allergies && (
        <p className="admin-participants__consent">
          {user.allergiesConsentAt
            ? t('admin.participants.allergiesConsent', { date: formatDate(user.allergiesConsentAt) })
            : t('admin.participants.noAllergiesConsent')}
        </p>
      )}
      <p className="admin-participants__consent">
        {user.termsVersion
          ? t('admin.participants.terms', { date: formatDate(user.termsAcceptedAt), version: formatDate(user.termsVersion) })
          : t('admin.participants.noTerms')}
      </p>
    </>
  );
}

// The backend guards these too (403); the form only says why the address can't be edited.
function EmailField({ values, error, onChange }) {
  const { t } = useTranslation();
  const { user: me } = useSession();
  const { role } = values.user;
  const lockedHint =
    (role === 'master_admin' && t('admin.participants.emailMasterHint')) ||
    (role === 'admin' && me?.role !== 'master_admin' && t('admin.participants.emailAdminHint'));
  return (
    <>
      <Field label={t('account.profile.fields.email')} hint={lockedHint || t('admin.participants.emailHint')} required error={error}>
        <TextInput
          type="email"
          value={values.email}
          readOnly={Boolean(lockedHint)}
          onChange={(event) => onChange('email', event.target.value)}
          autoComplete="off"
          spellCheck={false}
        />
      </Field>
      {isEmailChanged(values) && (
        <Alert tone="warning" title={t('admin.participants.emailChangeTitle')}>{t('admin.participants.emailChangeText')}</Alert>
      )}
    </>
  );
}

// Admins can only take a drawing away (moderation); drawing one is up to the person.
function DrawingField({ values, error, onChange }) {
  const { t } = useTranslation();
  const saved = values.user.avatar;
  const isRemoved = saved !== null && values.avatar === null;
  return (
    <Field label={t('admin.participants.drawing')} hint={t('admin.participants.drawingHint')} group error={error}>
      <div className="admin-participants__drawing">
        <span>{t(saved === null ? 'admin.participants.noDrawing' : isRemoved ? 'admin.participants.drawingRemoved' : 'admin.participants.hasDrawing')}</span>
        {saved !== null && (
          <Button size="s" variant={isRemoved ? 'outline' : 'danger'} onClick={() => onChange('avatar', isRemoved ? saved : null)}>
            {t(isRemoved ? 'admin.participants.keepDrawing' : 'admin.participants.removeDrawing')}
          </Button>
        )}
      </div>
    </Field>
  );
}
