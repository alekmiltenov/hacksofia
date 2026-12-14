import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { USE_MOCK_DATA } from '../api/client.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { prefersReducedMotion } from '../utils/seeded.js';
import './RegisterTicket.css';

const EMPTY = { name: '', email: '', phone: '' };
const EMAIL_RE = /^\S+@\S+\.\S+$/;
const PHONE_CHARS_RE = /^[+\d\s().-]+$/;
const STAGES = [
  { at: 0, key: 'signUp.stageHandshake' },
  { at: 0.3, key: 'signUp.stageVerify' },
  { at: 0.6, key: 'signUp.stageSign' },
  { at: 0.85, key: 'signUp.stageGranted' },
];

function isValidPhone(value) {
  const trimmed = value.trim();
  if (!PHONE_CHARS_RE.test(trimmed)) return false;
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

function stageKey(progress) {
  for (let i = STAGES.length - 1; i >= 0; i--) if (progress >= STAGES[i].at) return STAGES[i].key;
  return STAGES[0].key;
}

// Section 04: Fill-in-the-blank manifesto signup with a hacker-style slide-to-execute rail.
// Account creation only (Google or passwordless email link); team creation/joining happens after sign-in.
export default function RegisterTicket() {
  const { t } = useTranslation();
  const [form, setForm] = useState(EMPTY);
  const [status, setStatus] = useState('idle'); // idle | booting | done
  const [errorKey, setErrorKey] = useState(''); // a key, so the message follows a language switch
  const [result, setResult] = useState(null);
  const bootTimer = useRef(0);
  const { venue } = useEventContent();

  useEffect(() => () => clearTimeout(bootTimer.current), []);

  const update = (field) => (e) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    if (errorKey) setErrorKey('');
  };

  const cleanName = form.name.trim();
  const cleanEmail = form.email.trim().toLowerCase();
  const cleanPhone = form.phone.trim();
  const hasName = cleanName.length >= 2 && cleanName.length <= 60;
  const hasEmail = EMAIL_RE.test(cleanEmail);
  const hasPhone = isValidPhone(cleanPhone);
  const missing = [!hasName && 'NAME', !hasEmail && 'EMAIL', !hasPhone && 'PHONE'].filter(Boolean);
  const isBooting = status === 'booting';
  const isArmed = missing.length === 0 && !isBooting;
  const stepLock = status === 'done' ? 'signUp.stepVerified' : isBooting ? 'signUp.stepRunning' : isArmed ? 'signUp.stepReady' : 'signUp.stepLocked';
  const namePlaceholder = t('signUp.namePlaceholder');
  const firstName = result?.name?.split(' ')[0].toUpperCase();

  function submit(e, immediate = false) {
    e?.preventDefault();
    if (isBooting) return;
    if (!hasName) { setErrorKey('signUp.nameError'); return; }
    if (!hasEmail) { setErrorKey('signUp.emailError'); return; }
    if (!hasPhone) { setErrorKey('signUp.phoneError'); return; }

    setErrorKey('');
    const finish = () => {
      setResult({ kind: 'email', name: cleanName, email: cleanEmail });
      setStatus('done');
    };
    if (immediate || prefersReducedMotion()) {
      finish();
      return;
    }
    setStatus('booting');
    bootTimer.current = setTimeout(finish, 380);
  }

  function handleGoogle() {
    if (isBooting) return;
    setErrorKey('');
    setResult({ kind: 'google' });
    setStatus('done');
  }

  function reset() {
    clearTimeout(bootTimer.current);
    setForm(EMPTY);
    setResult(null);
    setErrorKey('');
    setStatus('idle');
  }

  return (
    <section id="register" className="section manifesto dots" aria-label={t('signUp.label')}>
      <div className="container">
        <div className="manifesto__head">
          <h2 className="section-title font-display">{t('signUp.title')}</h2>
          <button type="button" className="manifesto__google font-mono" disabled={isBooting} onClick={handleGoogle}>
            <GoogleMark />
            <span>{t('signUp.google')}</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>

        <div className="manifesto__sheet always-dark">
          <div className="manifesto__steps font-mono" aria-hidden="true">
            <span className={hasName ? 'is-lit' : ''}>{t('signUp.stepName')}</span>
            <span className={hasEmail ? 'is-lit' : ''}>{t('signUp.stepEmail')}</span>
            <span className={hasPhone ? 'is-lit' : ''}>{t('signUp.stepPhone')}</span>
            <span className={isArmed || isBooting || status === 'done' ? 'is-lit' : ''}>
              {t(stepLock)}
            </span>
          </div>

          {status === 'done' && result ? (
            <div className="manifesto__done" role="status">
              <div className="manifesto__stamp font-mono">
                {t(result.kind === 'google' ? 'signUp.previewGoogle' : USE_MOCK_DATA ? 'signUp.previewEmail' : 'signUp.linkSent')}
              </div>
              <p className="manifesto__done-title font-display">
                {result.kind === 'google'
                  ? t('signUp.googleTitle')
                  : venue.name
                    ? t('signUp.seeYouAt', { venue: venue.name.toUpperCase(), name: firstName })
                    : t('signUp.seeYou', { name: firstName })}
              </p>
              <p className="manifesto__done-copy">
                {t(result.kind === 'google' ? 'signUp.googleCopy' : USE_MOCK_DATA ? 'signUp.previewCopy' : 'signUp.sentCopy', { email: result.email })}
              </p>
              <div className="manifesto__done-actions font-mono">
                <Link to="/teams" className="button button--accent">{t('signUp.explore')}</Link>
                <button type="button" className="button button--outline" onClick={reset}>{t('signUp.another')}</button>
              </div>
            </div>
          ) : (
            <form className="manifesto__form" onSubmit={submit} noValidate>
              <p className="manifesto__sentence font-display">
                <span>{t('signUp.greeting')} </span>
                {/* the name and its comma stay together, so a line never starts with "," */}
                <span className="manifesto__group">
                  <input
                    className="manifesto__blank manifesto__blank--name"
                    style={{ '--chars': Math.max(namePlaceholder.length + 2, form.name.length + 2), '--shrink': Math.min(1, 14 / Math.max(14, form.name.length)) }}
                    value={form.name}
                    onChange={update('name')}
                    placeholder={namePlaceholder}
                    aria-label={t('signUp.nameLabel')}
                    autoComplete="name"
                    maxLength={60}
                    required
                  />
                  <span className="manifesto__comma">,</span>
                </span>{' '}
                <span className="manifesto__group">{t('signUp.reachMe')}</span>{' '}
                {/* email and phone travel as a pair */}
                <span className="manifesto__group">
                  <input
                    className="manifesto__blank manifesto__blank--mono"
                    style={{ '--chars': Math.max(18, form.email.length + 2) }}
                    type="email"
                    value={form.email}
                    onChange={update('email')}
                    placeholder="you@school.bg"
                    aria-label={t('signUp.emailLabel')}
                    autoComplete="email"
                    required
                  />
                  <input
                    className="manifesto__blank manifesto__blank--mono"
                    style={{ '--chars': Math.max(16, form.phone.length + 2) }}
                    type="tel"
                    value={form.phone}
                    onChange={update('phone')}
                    placeholder="+359 88 123 4567"
                    aria-label={t('signUp.phoneLabel')}
                    autoComplete="tel"
                    maxLength={24}
                    required
                  />
                </span>
              </p>

              {errorKey && <p className="manifesto__error" role="alert">{t(errorKey)}</p>}

              <ExecuteRail
                armed={isArmed}
                booting={isBooting}
                onSlideComplete={() => submit(null, true)}
              />
            </form>
          )}
        </div>
      </div>
    </section>
  );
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
