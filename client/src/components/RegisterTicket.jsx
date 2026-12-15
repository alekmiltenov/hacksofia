import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { USE_MOCK_DATA } from '../api/client.js';
import { getGoogleSignInUrl, requestSignInLink } from '../api/hackathonApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import { useTurnstile } from '../hooks/useTurnstile.js';
import { errorMessage } from '../i18n/format.js';
import { takeAfterSignIn } from '../utils/afterSignIn.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import { useToast } from '../ui/Toast.jsx';
import './RegisterTicket.css';

const EMAIL_RE = /^\S+@\S+\.\S+$/;
const GOOGLE_PENDING_KEY = 'hacksofia-google-sign-in';
// What a failed return from Google can put in /?signInError=… (see server/API.md)
const GOOGLE_ERROR_CODES = ['registration_closed', 'google_sign_in_failed'];
const STAGES = [
  { at: 0, key: 'signUp.stageHandshake' },
  { at: 0.3, key: 'signUp.stageVerify' },
  { at: 0.6, key: 'signUp.stageSign' },
  { at: 0.85, key: 'signUp.stageGranted' },
];

function stageKey(progress) {
  for (let i = STAGES.length - 1; i >= 0; i--) if (progress >= STAGES[i].at) return STAGES[i].key;
  return STAGES[0].key;
}

// Section 04, the sign-in step: a fill-in-the-blank sentence with a hacker-style slide-to-execute rail.
// Email sends a one-time sign-in link (it opens /sign-in/confirm); Google goes through the backend's Google flow.
// The profile and the team come after sign-in.
export default function RegisterTicket() {
  const { t, i18n } = useTranslation();
  const session = useSession();
  const isRegistrationClosed = !useEventContent().signUp.isOpen;
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | sent
  const [sentTo, setSentTo] = useState(''); // '' after a Google preview (no email)
  const [isGoogleBusy, setGoogleBusy] = useState(false);
  const googleError = useGoogleError();
  const [error, setError] = useState(googleError); // an ApiError, or { code } from a local check or from Google
  const { containerRef, getToken } = useTurnstile({
    enabled: !USE_MOCK_DATA && !session.isLoading && !session.user,
    language: i18n.language,
  });
  useProfileStepAfterGoogle(session);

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
      await requestSignInLink(cleanEmail, USE_MOCK_DATA ? '' : await getToken(), i18n.language);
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
    if (USE_MOCK_DATA) {
      setSentTo('');
      setStatus('sent');
      return;
    }
    setGoogleBusy(true);
    try {
      const url = await getGoogleSignInUrl(await getToken());
      setGooglePending(true);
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

  return (
    <section id="register" className="section manifesto dots" aria-label={t('signUp.label')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={t('signUp.title')}
          actions={!isSignedIn && (
            <Button variant="light" shadow loading={isGoogleBusy} disabled={isSending} onClick={continueWithGoogle}>
              <GoogleMark />
              <span>{t('signUp.google')}</span>
              <span aria-hidden="true">→</span>
            </Button>
          )}
        />

        <Card shadow className="manifesto__sheet always-dark">
          <div className="manifesto__steps font-mono" aria-hidden="true">
            {steps.map(([label, isLit]) => <span key={label} className={isLit ? 'is-lit' : ''}>{label}</span>)}
          </div>
          {/* outside the form, so the widget isn't torn out of the page when the form gives way to "check your inbox" */}
          <div ref={containerRef} className="manifesto__check" />

          {isSignedIn ? (
            <SignedIn session={session} />
          ) : status === 'sent' ? (
            <div className="manifesto__done" role="status">
              <Badge className="manifesto__stamp">{t(USE_MOCK_DATA ? 'signUp.previewStamp' : 'signUp.sentStamp')}</Badge>
              <p className="manifesto__done-title font-display">{t('signUp.sentTitle')}</p>
              <p className="manifesto__done-copy">
                {USE_MOCK_DATA ? t('signUp.previewCopy') : t('signUp.sentCopy', { email: sentTo })}
              </p>
              <div className="manifesto__done-actions">
                <Button variant="outline" size="s" onClick={reset}>{t('signUp.otherEmail')}</Button>
                <Button size="s" to="/teams">{t('signUp.explore')}</Button>
              </div>
            </div>
          ) : (
            <form className="manifesto__form" onSubmit={submit} noValidate>
              {isRegistrationClosed && <Alert tone="warning" role={null}>{t('signUp.closedNotice')}</Alert>}
              <p className="manifesto__sentence font-display">
                <span>{t('signUp.sentence')} </span>
                <input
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

              <ExecuteRail armed={isArmed} booting={isSending} onSlideComplete={() => submit(null)} />
            </form>
          )}
        </Card>
      </div>
    </section>
  );
}

function SignedIn({ session }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [isSigningOut, setSigningOut] = useState(false);
  const { user, team } = session;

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
        {t(user.isProfileComplete ? 'signUp.signedInCopy' : 'signUp.finishProfileCopy', { email: user.email })}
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

function signInErrorText(error, t) {
  if (!error.code) return t('signUp.networkError'); // fetch failed: the server couldn't be reached
  if (error.code === 'validation_failed') return t('signUp.emailError');
  if (error.code === 'not_found') return t('signUp.googleUnavailable'); // Google sign-in is turned off on the server
  if (error.code === 'too_many_requests' && error.retryAfter) {
    return t('signUp.retryIn', { count: Math.ceil(error.retryAfter / 60) });
  }
  return errorMessage(error.code);
}

// A failed Google sign-in comes back with its code in the address. The code is dropped from there, so a reload or a
// shared link doesn't show the message again.
function useGoogleError() {
  const navigate = useNavigate();
  const code = useSearchParams()[0].get('signInError');
  useEffect(() => {
    if (code !== null) navigate('/#register', { replace: true });
  }, [code, navigate]);
  return GOOGLE_ERROR_CODES.includes(code) ? { code } : null;
}

// Google sends people back to the home page. From there they go back to an invite link they opened before signing
// in, or a brand-new account goes on to the profile step.
function useProfileStepAfterGoogle({ user, isLoading }) {
  const navigate = useNavigate();
  useEffect(() => {
    if (isLoading || !isGooglePending()) return;
    setGooglePending(false);
    if (!user) return;
    const returnPath = takeAfterSignIn();
    if (returnPath) navigate(returnPath, { state: { askFirst: true } });
    else if (!user.isProfileComplete) navigate('/account');
  }, [isLoading, user, navigate]);
}

function setGooglePending(isPending) {
  try {
    if (isPending) sessionStorage.setItem(GOOGLE_PENDING_KEY, '1');
    else sessionStorage.removeItem(GOOGLE_PENDING_KEY);
  } catch {
    /* storage blocked: they just stay on the home page */
  }
}

function isGooglePending() {
  try {
    return sessionStorage.getItem(GOOGLE_PENDING_KEY) === '1';
  } catch {
    return false;
  }
}


/**
 * Slide-to-execute rail. Quiet until the form is filled in; then the knob can be dragged (or just clicked).
 * It's meant to feel physical: the knob trails your finger a touch and leans into the pull, springs back
 * with a little bounce if you let go early, leaves a trail of dots behind it, and (on phones that can)
 * ticks with a tiny vibration every quarter of the way and buzzes when it lands.
 */
function ExecuteRail({ armed, booting, onSlideComplete }) {
  const { t } = useTranslation();
  const railRef = useRef(null);
  const knobRef = useRef(null);
  const sim = useRef({ x: 0, v: 0, target: 0, travel: 1, dragging: false, raf: 0, quarter: 0, done: false, pct: 0, visible: false });
  const drag = useRef(null);
  const [pct, setPct] = useState(0);

  const write = () => {
    const s = sim.current;
    const p = Math.max(0, Math.min(1, s.x / s.travel));
    const lean = Math.max(-9, Math.min(9, s.v * -0.5)); // leans back against the pull
    railRef.current?.style.setProperty('--x', `${s.x}px`);
    railRef.current?.style.setProperty('--p', p);
    railRef.current?.style.setProperty('--lean', `${lean}deg`);
    const percent = Math.round(p * 100);
    if (s.pct !== percent) { s.pct = percent; setPct(percent); }
  };

  const step = () => {
    const s = sim.current;
    s.raf = 0;
    if (!s.visible || document.hidden) return;
    if (s.dragging) {
      const before = s.x;
      s.x += (s.target - s.x) * 0.38; // trails the finger slightly
      s.v = s.x - before;
    } else {
      s.v = (s.v + (s.target - s.x) * 0.16) * 0.72; // spring with a little overshoot
      s.x += s.v;
      if (s.x < 0) { s.x = 0; s.v = -s.v * 0.3; } // bounces off the start instead of sliding out of the rail
    }
    // a tick every quarter of the way
    const q = Math.floor((s.x / s.travel) * 4 + 0.001);
    if (s.dragging && q > s.quarter && q < 4) buzz(6);
    s.quarter = q;
    if (Math.abs(s.target - s.x) > 0.3 || Math.abs(s.v) > 0.3) {
      write();
      run();
      return;
    }
    s.x = s.target;
    s.v = 0;
    write();
    if (s.done) { s.done = false; buzz([14, 40, 24]); complete.current(); }
  };
  const complete = useRef(onSlideComplete);
  useEffect(() => { complete.current = onSlideComplete; }, [onSlideComplete]);
  const run = () => {
    const s = sim.current;
    if (s.visible && !document.hidden && !s.raf) s.raf = requestAnimationFrame(step);
  };

  useEffect(() => {
    const rail = railRef.current;
    const s = sim.current;
    let inView = false;
    const sync = () => {
      s.visible = inView && !document.hidden;
      rail.toggleAttribute('data-paused', !s.visible);
      if (s.visible) {
        if (s.done || s.x !== s.target || s.v) run();
      } else {
        cancelAnimationFrame(s.raf);
        s.raf = 0;
      }
    };
    const checkView = () => {
      const rect = rail.getBoundingClientRect();
      inView = rect.bottom > 0 && rect.top < window.innerHeight;
      sync();
    };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(([entry]) => {
      inView = entry.isIntersecting;
      sync();
    }) : null;
    io?.observe(rail);
    if (!io) {
      window.addEventListener('scroll', checkView, { passive: true });
      window.addEventListener('resize', checkView);
      checkView();
    }
    document.addEventListener('visibilitychange', sync);
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      io?.disconnect();
      window.removeEventListener('scroll', checkView);
      window.removeEventListener('resize', checkView);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the status text sits in the free space right of the knob, so it needs the knob's width
  useLayoutEffect(() => {
    const rail = railRef.current;
    const knob = knobRef.current;
    if (!rail || !knob) return undefined;
    const measure = () => rail.style.setProperty('--knob', `${knob.offsetWidth}px`);
    measure();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    ro?.observe(knob);
    if (!ro) window.addEventListener('resize', measure);
    return () => { ro?.disconnect(); window.removeEventListener('resize', measure); };
  }, []);

  // when the form becomes unfilled again (or after a reset), the knob slides home
  useEffect(() => {
    if (!armed && !booting && sim.current.x > 0) { sim.current.target = 0; run(); }
  }, [armed, booting]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e) => {
    if (!armed || booting || e.button > 0) return;
    const travel = railRef.current.clientWidth - knobRef.current.offsetWidth - 10;
    if (travel <= 24) return;
    const s = sim.current;
    s.travel = travel; s.dragging = true; s.done = false;
    drag.current = { id: e.pointerId, startX: e.clientX - s.x, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const raw = e.clientX - d.startX;
    if (Math.abs(raw - sim.current.x) > 4) d.moved = true;
    // past the end it stretches a little, like pulling against a stop
    const t = sim.current.travel;
    sim.current.target = raw < 0 ? raw * 0.2 : raw > t ? t + (raw - t) * 0.15 : raw;
    if (sim.current.target !== sim.current.x) run();
  };

  const release = (e) => {
    const d = drag.current;
    if (!d || (e && e.pointerId !== d.id)) return;
    const s = sim.current;
    s.dragging = false;
    drag.current = { moved: d.moved };
    if (e?.type === 'pointerup' && d.moved && s.target / s.travel >= 0.72) { s.target = s.travel; s.done = true; } else { s.target = 0; }
    run();
  };

  const onClick = (e) => {
    if (drag.current?.moved) e.preventDefault(); // a drag isn't a click
    drag.current = null;
  };

  const shown = booting ? 100 : pct;
  const statusLine = booting
    ? t('signUp.granting')
    : shown > 2
      ? `[${String(shown).padStart(3, '0')}%] ${t(stageKey(shown / 100))}` // percent first, so it shows even when the text gets cut on phones
      : armed
        ? t('signUp.slide')
        : '';

  return (
    <div
      ref={railRef}
      className={`rail font-mono${armed ? ' rail--armed' : ''}${booting ? ' rail--booting' : ''}`}
      style={booting ? { '--p': 1 } : undefined}
    >
      <span className="rail__fill" aria-hidden="true" />
      <span className="rail__label" aria-hidden="true">{statusLine}</span>
      <button
        ref={knobRef}
        type="submit"
        className="rail__knob font-display"
        disabled={booting}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={() => { if (drag.current?.id != null) release(); }}
        onClick={onClick}
      >
        <span>{t(booting ? 'signUp.running' : 'signUp.execute')}</span>
        <span className="rail__grip" aria-hidden="true"><i /><i /><i /></span>
      </button>
    </div>
  );
}

/** A tiny vibration where the device supports it (Android browsers; iPhones ignore it). */
function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed here */ }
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
