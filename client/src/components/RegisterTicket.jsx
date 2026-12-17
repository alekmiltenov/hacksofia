import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getGoogleSignInUrl, requestSignInLink } from '../api/hackathonApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import { useTurnstile } from '../hooks/useTurnstile.js';
import { errorMessage } from '../i18n/format.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import ExecuteRail from './ExecuteRail.jsx';
import { setGooglePending, useGoogleError, useProfileStepAfterGoogle } from './googleReturn.js';
import SignedIn from './SignedIn.jsx';
import './RegisterTicket.css';

const EMAIL_RE = /^\S+@\S+\.\S+$/;

// Section 04, the sign-in step: a fill-in-the-blank sentence with a hacker-style slide-to-execute rail.
// Email sends a one-time sign-in link (it opens /sign-in/confirm); Google goes through the backend's Google flow.
// The profile and the team come after sign-in.
export default function RegisterTicket() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const { signUp, isGoogleSignInEnabled, refreshSettings } = useEventContent();
  const { isWaiting } = signUp;
  // Sign-ups are off: the form takes the email of anyone without an account
  const texts = isWaiting
    ? { title: t('signUp.waitTitle'), sentence: t('signUp.waitSentence'), hint: t('signUp.waitSlide') }
    : { title: signUp.isOpen ? t('signUp.title') : t('account.signIn'), sentence: t('signUp.sentence'), hint: t('signUp.slide') };
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [sentTo, setSentTo] = useState('');
  const [isGoogleBusy, setGoogleBusy] = useState(false);
  const doneRef = useRef(null); // the "check your inbox" notice
  const emailRef = useRef(null);
  const wasSent = useRef(false);
  const googleError = useGoogleError();
  const [error, setError] = useState(googleError); // an ApiError, or { code } from a local check or from Google
  const { containerRef, getToken } = useTurnstile({
    enabled: !session.isLoading && !session.user,
    language: i18n.language,
  });
  useProfileStepAfterGoogle(session);

  // The form's button is replaced by the notice, and the notice by the form again: focus follows, but only if it fell to
  // the page. Someone who moved on meanwhile stays where they are, and a sign-in from another tab leaves no notice.
  useEffect(() => {
    if (document.activeElement === document.body) {
      if (status === 'sent') doneRef.current?.focus();
      else if (wasSent.current) emailRef.current?.focus();
    }
    wasSent.current = status === 'sent';
  }, [status]);

  const cleanEmail = email.trim().toLowerCase();
  const hasEmail = EMAIL_RE.test(cleanEmail);
  const isSending = status === 'sending';
  const isBusy = isSending || isGoogleBusy;
  const isArmed = hasEmail && !isBusy;
  const isSignedIn = Boolean(session.user);
  const steps = [
    [t('signUp.steps.email'), hasEmail || status === 'sent' || isSignedIn],
    [t('signUp.steps.check'), isBusy || status === 'sent' || isSignedIn],
    [t('signUp.steps.sent'), status === 'sent' || isSignedIn],
    [t('signUp.steps.signedIn'), isSignedIn],
  ];

  async function submit(e) {
    e?.preventDefault();
    if (isBusy) return;
    if (!hasEmail) {
      setError({ code: 'validation_failed' });
      return;
    }
    setError(null);
    setStatus('sending');
    try {
      await requestSignInLink(cleanEmail, await getToken(), i18n.language);
      await refreshSettings(); // an admin may have closed sign-ups since this page was opened: then no link was sent
      setSentTo(cleanEmail);
      setStatus('sent');
    } catch (caught) {
      setError(caught);
      setStatus('idle');
    }
  }

  async function continueWithGoogle() {
    if (isBusy) return;
    setError(null);
    setGoogleBusy(true);
    try {
      const url = await getGoogleSignInUrl(await getToken());
      setGooglePending(true);
      // The browser keeps this page, and its state, for the Back button
      window.addEventListener('pagehide', () => setGoogleBusy(false), { once: true });
      window.location.assign(url);
    } catch (caught) {
      setError(caught);
      setGoogleBusy(false);
    }
  }

  function reset() {
    setEmail('');
    setError(null);
    setStatus('idle');
  }

  // The next person at this computer gets an empty form after a sign-out, also when a request answers after the sign-in
  useEffect(() => {
    if (isSignedIn) reset();
  }, [isSignedIn, status, error]);

  return (
    <section id="register" data-section="signUp" tabIndex={-1} className="section manifesto dots" aria-label={t('signUp.label')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={isSignedIn ? t('signUp.nextTitle') : texts.title}
          actions={!isSignedIn && isGoogleSignInEnabled && (
            <Button variant="light" shadow loading={isGoogleBusy} disabled={isSending} onClick={continueWithGoogle}>
              <GoogleMark />
              <span>{t('signUp.google')}</span>
              <span aria-hidden="true">→</span>
            </Button>
          )}
        />

        <Card shadow className="manifesto__sheet always-dark">
          {!isWaiting && (
            <div className="manifesto__steps font-mono" aria-hidden="true">
              {steps.map(([label, isLit]) => <span key={label} className={isLit ? 'is-lit' : ''}>{label}</span>)}
            </div>
          )}
          {/* outside the form, so the widget isn't torn out of the page when the form gives way to "check your inbox" */}
          <div ref={containerRef} className="manifesto__check" />

          {isSignedIn ? (
            <SignedIn session={session} />
          ) : status === 'sent' ? (
            <SentNotice ref={doneRef} email={sentTo} isWaiting={isWaiting} onReset={reset} />
          ) : (
            <form className="manifesto__form" onSubmit={submit} noValidate>
              {signUp.isOpen ? (
                <p className="manifesto__have-account">{t('signUp.haveAccount')}</p>
              ) : (
                <Alert tone="warning" role={null}>{t(isWaiting ? 'signUp.waitNotice' : 'signUp.closedNotice')}</Alert>
              )}
              <p className="manifesto__sentence font-display">
                <span>{texts.sentence} </span>
                <input
                  ref={emailRef}
                  className="manifesto__blank manifesto__blank--mono"
                  style={{ '--chars': Math.max(18, email.length + 2) }}
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    setError(null);
                  }}
                  placeholder={t('signUp.emailPlaceholder')}
                  aria-label={t('signUp.emailLabel')}
                  aria-invalid={error?.code === 'validation_failed' || undefined}
                  autoComplete="email"
                  maxLength={254}
                  required
                />
              </p>

              {error && <Alert tone="error">{signInErrorText(error, t)}</Alert>}

              <ExecuteRail armed={isArmed} booting={isSending} hint={texts.hint} onSlideComplete={() => submit(null)} />
              {/* In a new tab, so the typed email stays */}
              <p className="manifesto__legal font-mono">
                <Link to="/privacy" target="_blank">{t('legal.privacyTitle')}</Link> · <Link to="/rules" target="_blank">{t('legal.rulesTitle')}</Link>
              </p>
            </form>
          )}
        </Card>
      </div>
    </section>
  );
}

// The "check your inbox" or "we'll write to you" notice; the page puts focus on it (`ref`) when it replaces the form.
function SentNotice({ ref, email, isWaiting, onReset }) {
  const { t } = useTranslation();
  const prefix = isWaiting ? 'signUp.waitSent' : 'signUp.sent';
  return (
    <div ref={ref} tabIndex={-1} className="manifesto__done" role="status">
      <Badge className="manifesto__stamp">{t(`${prefix}Stamp`)}</Badge>
      <p className="manifesto__done-title font-display">{t(`${prefix}Title`)}</p>
      <p className="manifesto__done-copy">{t(`${prefix}Copy`, { email })}</p>
      <div className="manifesto__done-actions">
        <Button variant="outline" size="s" onClick={onReset}>{t('signUp.otherEmail')}</Button>
        <Button size="s" to="/teams">{t('signUp.explore')}</Button>
      </div>
    </div>
  );
}

function signInErrorText(error, t) {
  if (error.code === 'validation_failed') return t('signUp.emailError');
  if (error.code === 'too_many_requests' && error.retryAfter) {
    return t('signUp.retryIn', { count: Math.ceil(error.retryAfter / 60) });
  }
  return errorMessage(error.code);
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path fill="currentColor" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="currentColor" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="currentColor" d="M3.97 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3.01-2.33z" />
      <path fill="currentColor" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}
