import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateMe } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage, skillName } from '../../i18n/format.js';
import { keepTyped } from '../../utils/keepTyped.js';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import FormError from '../../ui/FormError.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import Select from '../../ui/Select.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { countCharacters, gradeOptions, LIMITS, SKILLS, toFieldErrors, toForm, toProfileBody, TSHIRT_SIZES, validateProfile } from './profile.js';

const fieldId = (field) => `account-${field}`;

// Every profile field from AGENTS.md §6. `form` lives in the page, so a draft survives switching tabs.
export default function ProfileForm({ user, form, onChange }) {
  const { t, i18n } = useTranslation();
  const { refresh, checkSignedInAs } = useSession();
  const showToast = useToast();
  const formRef = useRef(null);
  const hasNewErrors = useRef(false); // only a save moves focus to its errors, not an error going away
  const [errors, setErrors] = useState({}); // { field: code }
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);

  const label = (field) => t(`account.profile.fields.${field}`);
  const fieldError = (field) => errors[field] && errorMessage(errors[field]);
  // An error goes away as soon as its field is changed
  function change(field, value) {
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => name !== field)));
    onChange((current) => ({ ...current, [field]: value }));
  }
  const update = (field) => (event) => change(field, event.target.value);
  const props = (field) => ({ id: fieldId(field), label: label(field), error: fieldError(field) });
  const errorList = Object.entries(errors).map(([field, code]) => ({
    fieldId: field in form ? fieldId(field) : undefined,
    message: t('account.profile.errorLine', { field: field in form ? label(field) : field, message: errorMessage(code) }),
  }));
  // Focus goes to the first invalid field, or else to the box at the top. A box that takes focus is read out then,
  // so it isn't an alert as well, which would read it twice.
  const hasInvalidField = errorList.some((error) => error.fieldId);

  // Save sits far below the summary, so bring what went wrong into view and move focus there
  useEffect(() => {
    if (!hasNewErrors.current) return;
    hasNewErrors.current = false;
    const problem = formRef.current.querySelector('[aria-invalid="true"]') ?? formRef.current.firstElementChild;
    problem.scrollIntoView?.({ block: 'center' }); // jsdom has no scrolling
    problem.focus({ preventScroll: true });
  }, [errors, saveError]);

  async function save(event) {
    event.preventDefault();
    const found = validateProfile(form);
    setErrors(found);
    setSaveError(null);
    if (Object.keys(found).length > 0) {
      hasNewErrors.current = true;
      return;
    }
    setIsSaving(true);
    const submitted = form;
    try {
      // The first save takes the site's language as the account's; after that the language setting owns it.
      const body = toProfileBody(form);
      await checkSignedInAs(user.id); // another tab may have switched accounts; the page then shows the one signed in now
      const saved = await updateMe(user.isProfileComplete ? body : { ...body, locale: i18n.language });
      onChange((current) => keepTyped(current, submitted, toForm(saved.user))); // the server's trimmed values, but not over text typed meanwhile
      await refresh();
      showToast(t('account.profile.saved'), { tone: 'success' });
    } catch (caught) {
      if (caught.code === 'account_changed') {
        showToast(errorMessage(caught.code), { tone: 'error' });
      } else {
        hasNewErrors.current = true;
        const fields = toFieldErrors(caught);
        setErrors(fields);
        if (Object.keys(fields).length === 0) setSaveError(caught); // else the list names the fields
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form ref={formRef} className="account-profile" noValidate onSubmit={save} aria-label={t('account.profile.label')}>
      {errorList.length > 0 && <FormError tabIndex={-1} role={hasInvalidField ? undefined : null} title={t('account.profile.fixFields', { count: errorList.length })} errors={errorList} />}
      {saveError && <Alert tone="error" tabIndex={-1} role={null}>{errorMessage(saveError.code)}</Alert>}

      <div className="account-profile__group">
        <h3 className="account-profile__title">{t('account.profile.publicTitle')}</h3>
        <p className="account-profile__note">{t('account.profile.publicNote')}</p>
        <div className="account-profile__grid">
          <Field {...props('name')} hint={t('account.profile.lengthHint', { min: 2, max: LIMITS.name[1] })} required>
            <TextInput name="name" value={form.name} onChange={update('name')} autoComplete="name" />
          </Field>
          <Field {...props('school')} hint={t('account.profile.lengthHint', { min: 2, max: LIMITS.school[1] })} required>
            <TextInput name="school" value={form.school} onChange={update('school')} autoComplete="organization" />
          </Field>
          <Field {...props('grade')} required>
            <Select name="grade" options={gradeOptions()} placeholder={t('account.profile.gradePlaceholder')} value={form.grade} onChange={update('grade')} />
          </Field>
          <Field {...props('github')} hint={t('account.profile.githubHint')}>
            <TextInput name="github" value={form.github} onChange={update('github')} autoComplete="off" spellCheck={false} />
          </Field>
        </div>
        <Field {...props('skills')} hint={t('account.profile.skillsHint')} required group requiredLabel={t('account.profile.required')}>
          <ChipSelect
            name="skills"
            options={SKILLS.map((skill) => ({ value: skill, label: skillName(skill) }))}
            value={form.skills}
            onChange={(skills) => change('skills', skills)}
          />
        </Field>
        <Field {...props('bio')} hint={t('account.profile.countHint', { count: countCharacters(form.bio), max: LIMITS.bio[1] })}>
          <TextArea name="bio" rows={4} value={form.bio} onChange={update('bio')} />
        </Field>
      </div>

      <Card className="account-profile__group account-profile__private">
        <h3 className="account-profile__title">
          <Badge tone="outline">{t('account.profile.privateBadge')}</Badge>
          {t('account.profile.privateTitle')}
        </h3>
        <p className="account-profile__note">{t('account.profile.privateNote')}</p>
        <div className="account-profile__grid">
          <Field id={fieldId('email')} label={t('account.profile.fields.email')} hint={t('account.profile.emailHint')}>
            <TextInput type="email" value={user.email} readOnly />
          </Field>
          <Field {...props('phone')} hint={t('account.profile.phoneHint')} required>
            <TextInput type="tel" name="phone" value={form.phone} onChange={update('phone')} autoComplete="tel" placeholder="+359888123456" />
          </Field>
        </div>
        <Field {...props('tshirtSize')} required group>
          <RadioGroup
            name="tshirtSize"
            options={TSHIRT_SIZES.map((size) => ({ value: size, label: size }))}
            value={form.tshirtSize}
            onChange={(tshirtSize) => change('tshirtSize', tshirtSize)}
          />
        </Field>
        <Field {...props('allergies')} hint={t('account.profile.countHint', { count: countCharacters(form.allergies), max: LIMITS.allergies[1] })}>
          <TextArea name="allergies" rows={2} value={form.allergies} onChange={update('allergies')} />
        </Field>
      </Card>

      <Button type="submit" loading={isSaving} className="account-profile__save">{t('account.profile.save')}</Button>
    </form>
  );
}
