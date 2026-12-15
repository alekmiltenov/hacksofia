import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '../i18n/format.js';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import { useToast } from '../ui/Toast.jsx';

export default function SignedIn({ session }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [isSigningOut, setSigningOut] = useState(false);
  const { user, team } = session;
  const unfinishedKey = user.termsVersion ? 'signUp.termsChangedCopy' : 'signUp.finishProfileCopy';
  const copyKey = !user.isProfileComplete ? unfinishedKey : team ? 'signUp.hasTeamCopy' : 'signUp.signedInCopy';

  async function signOut() {
    setSigningOut(true);
    try {
      await session.signOut();
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    }
    setSigningOut(false);
  }

  return (
    <div className="manifesto__done" role="status">
      <Badge className="manifesto__stamp">{t('signUp.signedInStamp')}</Badge>
      <p className="manifesto__done-title font-display">
        {user.name ? t('signUp.helloName', { name: user.name.split(' ')[0].toUpperCase() }) : t('signUp.signedInTitle')}
      </p>
      <p className="manifesto__done-copy">
        {t(copyKey, { email: user.email })}
      </p>
      <div className="manifesto__done-actions">
        {!user.isProfileComplete ? (
          <Button size="s" to="/account">{t('signUp.finishProfile')}</Button>
        ) : team ? (
          <Button size="s" to={`/teams/${team.id}`}>{t('signUp.myTeam')}</Button>
        ) : (
          <Button size="s" to="/teams">{t('signUp.explore')}</Button>
        )}
        <Button variant="outline" size="s" loading={isSigningOut} onClick={signOut}>{t('signUp.signOut')}</Button>
      </div>
    </div>
  );
}
