import { useEffect, useRef, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import { updateMe } from '../../api/hackathonApi.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage, formatDate, skillName } from '../../i18n/format.js';
import { takeAfterSignIn } from '../../utils/afterSignIn.js';
import { keepTyped } from '../../utils/keepTyped.js';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import Checkbox from '../../ui/Checkbox.jsx';
import ChipSelect from '../../ui/ChipSelect.jsx';
import Field from '../../ui/Field.jsx';
import FormError from '../../ui/FormError.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import Select from '../../ui/Select.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { countCharacters, gradeOptions, LIMITS, SKILLS, toFieldErrors, toOwnForm, toProfileBody, TSHIRT_SIZES, validateProfile } from './profile.js';

// In a new tab, so nothing typed is lost
const TERMS_LINKS = {
  rules: <a href="/rules" target="_blank" rel="noreferrer" />,
  privacy: <a href="/privacy" target="_blank" rel="noreferrer" />,
};

const fieldId = (field) => `account-${field}`;

// Every profile field from AGENTS.md §6. `form` lives in the page, so a draft survives switching tabs.
export default function ProfileForm({ user, form, onChange }) {
  const { t, i18n } = useTranslation();
  const { refresh } = useSession();
  const { termsVersion, refreshSettings } = useEventContent();
  const showToast = useToast();
  const formRef = useRef(null);
  const hasNewErrors = useRef(false); // only a save moves focus to its errors, not an error going away
  const [errors, setErrors] = useState({}); // { field: code }
  const [saveError, setSaveError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [returnPath, setReturnPath] = useState(null);

  const label = (field) => t(`account.profile.fields.${field}`);
  // The consents have their own words for some codes
  const fieldError = (field) => errors[field] && t(`account.profile.errors.${field}.${errors[field]}`, errorMessage(errors[field]));
  // An error goes away as soon as its field is changed. The allergies take their consent's along: emptied, they need none.
  function change(field, value) {
    const gone = field === 'allergies' ? ['allergies', 'allergiesConsent'] : [field];
    setErrors((current) => Object.fromEntries(Object.entries(current).filter(([name]) => !gone.includes(name))));
    onChange((current) => ({ ...current, [field]: value }));
  }
  const update = (field) => (event) => change(field, event.target.value);
  const props = (field) => ({ id: fieldId(field), label: label(field), error: fieldError(field) });
  const errorList = Object.keys(errors).map((field) => ({
    fieldId: field in form ? fieldId(field) : undefined,
    message: t('account.profile.errorLine', { field: field in form ? label(field) : field, message: fieldError(field) }),
  }));
  // Focus goes to the first invalid field, or else to the box at the top. A box that takes focus is read out then,
  // so it isn't an alert as well, which would read it twice.
  const hasInvalidField = errorList.some((error) => error.fieldId);

  // After the first save only a new version of the terms makes a profile incomplete. A complete one has to agree as soon as
  // this tab knows of a newer version.
  const asksForTerms = !user.isProfileComplete || (termsVersion !== null && user.termsVersion !== termsVersion);

  // The terms may have changed since this tab loaded the settings
  useEffect(() => {
    if (!user.isProfileComplete) refreshSettings();
  }, [user.isProfileComplete]);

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
    if (form.allergies.trim() && !form.allergiesConsent) found.allergiesConsent = 'required';
    if (asksForTerms && termsVersion && !form.termsVersion) found.termsVersion = 'required';
    setErrors(found);
    setSaveError(null);
    if (Object.keys(found).length > 0) {
      hasNewErrors.current = true;
      return;
    }
    if (asksForTerms && !termsVersion) {
      // The settings didn't load, so there is no version to agree to yet: ask for them again
      setIsSaving(true);
      const hasLoaded = await refreshSettings();
      setIsSaving(false);
      hasNewErrors.current = true;
      if (hasLoaded) setErrors({ termsVersion: 'required' });
      else setSaveError({ code: 'terms_not_loaded' });
      return;
    }
    setIsSaving(true);
    const submitted = form;
    try {
      const { termsVersion: agreedVersion, allergiesConsent, ...profile } = form;
      const body = toProfileBody(profile);
      if (body.allergies) body.allergiesConsent = allergiesConsent;
      if (asksForTerms) body.termsVersion = agreedVersion;
      // The first save takes the site's language as the account's; after that the language setting owns it.
      if (!user.school) body.locale = i18n.language;
      const saved = await updateMe(body);
      await refresh();
      onChange((current) => keepTyped(current, submitted, toOwnForm(saved.user))); // the server's trimmed values, but not over text typed meanwhile
      showToast(t('account.profile.saved'), { tone: 'success' });
      if (!user.isProfileComplete) setReturnPath(takeAfterSignIn());
    } catch (caught) {
      hasNewErrors.current = true;
      const fields = toFieldErrors(caught);
      if (fields.termsVersion) {
        // There is a newer version than this tab knows: get it, so it can be read and agreed to
        refreshSettings();
        onChange((current) => ({ ...current, termsVersion: '' }));
      }
      setErrors(fields);
      if (Object.keys(fields).length === 0) setSaveError(caught); // else the list names the fields
    } finally {
      setIsSaving(false);
    }
  }

  // A completed profile brings someone who came for an invite link back to it, to press Join. Rendered instead of calling
  // navigate(), so someone who left while it was saving stays where they went. An unsaved avatar drawing stays a draft.
  if (returnPath) return <Navigate to={returnPath} replace state={{ askFirst: true }} />;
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
        {form.allergies.trim() && (
          <Field {...props('allergiesConsent')} required group>
            <Checkbox
              label={t('account.profile.allergiesConsent')}
              hint={t('account.profile.allergiesConsentHint')}
              checked={form.allergiesConsent}
              onChange={(event) => change('allergiesConsent', event.target.checked)}
              required
            />
          </Field>
        )}
      </Card>

      {asksForTerms ? (
        <Field {...props('termsVersion')} required group>
          <Checkbox
            label={<Trans i18nKey="account.profile.terms" components={TERMS_LINKS} />}
            hint={t(termsVersion ? 'account.profile.termsHint' : 'account.profile.termsMissing')}
            checked={form.termsVersion !== ''}
            onChange={(event) => change('termsVersion', event.target.checked ? termsVersion : '')}
            disabled={!termsVersion}
            required
          />
        </Field>
      ) : (
        <p className="account-profile__agreed">
          <Trans i18nKey="account.profile.termsAgreed" values={{ date: formatDate(user.termsAcceptedAt) }} components={TERMS_LINKS} />
        </p>
      )}

      <Button type="submit" loading={isSaving} className="account-profile__save">{t('account.profile.save')}</Button>
    </form>
  );
}
