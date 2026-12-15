import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { updateMe } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { setLanguage } from '../../i18n/i18n.js';
import { errorMessage } from '../../i18n/format.js';
import Field from '../../ui/Field.jsx';
import RadioGroup from '../../ui/RadioGroup.jsx';
import { useToast } from '../../ui/Toast.jsx';

// Each language is named in itself, so these are not translated.
const OPTIONS = [
  { value: 'bg', label: 'Български' },
  { value: 'en', label: 'English' },
];

// The saved `locale` is the language of the emails we send; choosing it here switches the site too.
export default function LanguageSettings({ user }) {
  const { t, i18n } = useTranslation();
  const { refresh, checkSignedInAs } = useSession();
  const showToast = useToast();
  const [pending, setPending] = useState(null); // the choice being saved

  async function choose(locale) {
    setPending(locale);
    try {
      await checkSignedInAs(user.id); // another tab may have switched accounts
      await updateMe({ locale });
      setLanguage(locale); // only once saved, so a failed save leaves the site in the language the radio shows
      await refresh();
      // `t` still speaks the language this was clicked in; i18n.t speaks the new one
      showToast(i18n.t('account.language.saved'), { tone: 'success' });
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    } finally {
      setPending(null);
    }
  }

  return (
    <Field label={t('account.language.label')} hint={t('account.language.hint')} group>
      <RadioGroup name="locale" options={OPTIONS} value={pending ?? user.locale} onChange={choose} disabled={pending !== null} />
    </Field>
  );
}
