import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { emailWaitingPeople, getAdminSettings, getWaitingCount, updateAdminSettings } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { errorMessage } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Section from '../../ui/Section.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';

// Switches sign-ups on and off (the `signUpsOpen` setting), and tells the people who tried while they were off.
export default function SignUpsSection() {
  const { t } = useTranslation();
  const showToast = useToast();
  const { refreshSettings } = useEventContent();
  const { data, error, reload } = useApi(loadSignUps, []);
  const [confirming, setConfirming] = useState(null); // null | 'open' | 'close' | 'email'
  const [isBusy, setIsBusy] = useState(false);
  const switchRef = useRef(null);
  const hadEmailButton = useRef(false);
  const switchAction = data?.isSwitchedOn ? 'close' : 'open';
  const count = data?.waitingCount;

  // The email button goes away once nobody is waiting, and focus would fall to the page's start
  useEffect(() => {
    if (hadEmailButton.current && count === 0 && document.activeElement === document.body) switchRef.current.focus();
    hadEmailButton.current = count > 0;
  }, [count]);

  async function runConfirmed() {
    setIsBusy(true);
    try {
      if (confirming === 'email') {
        const sent = await emailWaitingPeople();
        showToast(t('admin.signUps.emailDone', { count: sent }), { tone: 'success' });
      } else {
        await updateAdminSettings({ signUpsOpen: confirming === 'open' });
        refreshSettings(); // the sign-up buttons and form on the site follow the switch
        showToast(t(`admin.signUps.${confirming}Done`), { tone: 'success' });
      }
    } catch (caught) {
      showToast(errorMessage(caught.code), { tone: 'error' });
    }
    reload(); // also after a failure: some of the emails may have gone out
    setConfirming(null);
    setIsBusy(false);
  }

  return (
    <Section title={t('admin.signUps.title')}>
      {error && (
        <ErrorState title={t('admin.signUps.loadFailed')} onRetry={reload}>
          {errorMessage(error.code)}
        </ErrorState>
      )}
      {!error && !data && <Spinner />}
      {data && (
        <>
          <p className="admin__note">{t(`admin.signUps.state.${data.state}`)}</p>
          <p className="admin__note">{t('admin.signUps.waiting', { count })}</p>
          <div className="admin__buttons">
            <Button ref={switchRef} onClick={() => setConfirming(switchAction)}>{t(`admin.signUps.${switchAction}`)}</Button>
            {count > 0 && (
              <Button variant="outline" disabled={data.state !== 'open'} onClick={() => setConfirming('email')}>
                {t('admin.signUps.email')}
              </Button>
            )}
          </div>
        </>
      )}
      {confirming && (
        <ConfirmDialog
          open
          title={t(`admin.signUps.${confirming}Title`, { count })}
          confirmLabel={t(`admin.signUps.${confirming}`)}
          loading={isBusy}
          onConfirm={runConfirmed}
          onCancel={() => setConfirming(null)}
        >
          <p>{t(`admin.signUps.${confirming}Text`)}</p>
        </ConfirmDialog>
      )}
    </Section>
  );
}

async function loadSignUps() {
  const [settings, waitingCount] = await Promise.all([getAdminSettings(), getWaitingCount()]);
  const deadline = settings.registrationDeadline;
  let state = 'open';
  if (!settings.signUpsOpen) state = 'off';
  else if (deadline && new Date(deadline) <= new Date()) state = 'deadlinePassed';
  return { state, isSwitchedOn: settings.signUpsOpen, waitingCount };
}
