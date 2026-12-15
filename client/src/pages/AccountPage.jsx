import { useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import { useTranslation } from 'react-i18next';
import PendingCount from '../components/PendingCount.jsx';
import SessionLoadError from '../components/SessionLoadError.jsx';
import { useSession } from '../hooks/useSession.jsx';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Section from '../ui/Section.jsx';
import Spinner from '../ui/Spinner.jsx';
import Tabs from '../ui/Tabs.jsx';
import AvatarEditor from './account/AvatarEditor.jsx';
import DeleteAccount from './account/DeleteAccount.jsx';
import Inbox from './account/Inbox.jsx';
import LanguageSettings from './account/LanguageSettings.jsx';
import LeaveGuard from '../components/LeaveGuard.jsx';
import ProfileForm from './account/ProfileForm.jsx';
import { toOwnForm } from './account/profile.js';
import { useAvatarDraft } from './account/useAvatarDraft.js';
import './AccountPage.css';

const PHONE_QUERY = '(max-width: 640px)';

// The signed-in person's account: profile, avatar, inbox, language and deleting the account.
// New accounts land here after sign-in (SignInConfirmPage) to complete the profile.
export default function AccountPage() {
  const { t } = useTranslation();
  const { user, team, isLoading, error } = useSession();

  if (isLoading) return <section className="container section"><Spinner label={t('account.loading')} /></section>;
  if (!user && error) return <SessionLoadError />;
  if (!user) {
    return (
      <section className="container section">
        <PageHeader eyebrow={t('account.eyebrow')} title={t('account.signedOutTitle')} />
        <Button to="/#register">{t('account.signIn')}</Button>
      </section>
    );
  }
  return <Account key={user.id} user={user} hasTeam={Boolean(team)} />;
}

// Tabs on wider screens, every part stacked on phones.
function Account({ user, hasTeam }) {
  const { t } = useTranslation();
  const [tab, setTab] = useState('profile'); // the open tab, or on phones the part that last had the focus
  const isPhone = useIsPhone(tab);
  const [form, setForm] = useState(() => toOwnForm(user)); // above the tabs, so a draft survives switching
  const avatarDraft = useAvatarDraft(user); // the same, with its undo history
  const incompleteKey = user.termsVersion ? 'termsChanged' : 'incomplete'; // nothing else can go missing after the first save
  // The profile's first field takes the focus, which also scrolls to it on phones
  function showProfile() {
    flushSync(() => setTab('profile')); // on wider screens the field only exists once its tab is open
    document.getElementById('account-name')?.focus();
  }
  const parts = [
    { id: 'profile', label: t('account.tabs.profile'), content: <ProfileForm user={user} form={form} onChange={setForm} /> },
    {
      id: 'avatar',
      label: t('account.tabs.avatar'),
      content: <AvatarEditor user={user} draft={avatarDraft} />,
    },
    {
      id: 'inbox',
      // the open tab is filled with the accent, so the badge is only filled while the tab is closed
      label: <>{t('account.tabs.inbox')} <PendingCount tone={!isPhone && tab === 'inbox' ? 'outline' : 'accent'} /></>,
      content: <Inbox onShowProfile={showProfile} onLastAnswered={() => focusPart('inbox')} />,
    },
    { id: 'language', label: t('account.tabs.language'), content: <LanguageSettings user={user} /> },
    { id: 'danger', label: t('account.tabs.danger'), content: <DeleteAccount /> },
  ];
  // A tab's panel has no heading of its own, so its sections would jump from the title to the third level
  const tabs = parts.map((part) => ({ ...part, content: <><h2 className="visually-hidden">{part.label}</h2>{part.content}</> }));

  return (
    <section className="container section account-page">
      <PageHeader
        eyebrow={t('account.eyebrow')}
        title={user.name ? t('account.hello', { name: user.name }) : t('account.title')}
        description={t('account.signedInAs', { email: user.email })}
        actions={user.isProfileComplete && !hasTeam && (
          <>
            <Button to="/teams/new">{t('account.createTeam')}</Button>
            <Button variant="outline" to="/teams">{t('account.findTeam')}</Button>
          </>
        )}
      />
      {!user.isProfileComplete && (
        <Alert tone="warning" title={t(`account.${incompleteKey}.title`)} className="account-page__incomplete">
          {t(`account.${incompleteKey}.text`)}
        </Alert>
      )}
      {isPhone ? (
        parts.map((part) => (
          <Section key={part.id} id={`account-${part.id}`} title={part.label} onFocus={() => setTab(part.id)}>{part.content}</Section>
        ))
      ) : (
        <Tabs label={t('account.tabs.label')} tabs={tabs} value={tab} onChange={setTab} />
      )}
      <LeaveGuard isBlocking={avatarDraft.isDirty}>{t('account.leave.avatar')}</LeaveGuard>
    </section>
  );
}

// Swapping the layout removes the control that has the focus: the part it was in takes the focus instead
function useIsPhone(part) {
  const [isPhone, setIsPhone] = useState(() => window.matchMedia?.(PHONE_QUERY).matches ?? false);
  useEffect(() => {
    const phone = window.matchMedia?.(PHONE_QUERY);
    function swapLayout() {
      const hadFocus = document.activeElement !== document.body;
      flushSync(() => setIsPhone(phone.matches));
      if (hadFocus && document.activeElement === document.body) focusPart(part);
    }
    phone?.addEventListener('change', swapLayout);
    return () => phone?.removeEventListener('change', swapLayout);
  }, [part]);
  return isPhone;
}

// Focuses the open tab on wider screens, the part's heading on phones
function focusPart(part) {
  const heading = document.querySelector(`#account-${part} h2`);
  if (heading) heading.tabIndex = -1; // a heading can't take the focus without it
  (heading ?? document.querySelector('.account-page [aria-selected="true"]')).focus();
}
