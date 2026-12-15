import { useTranslation } from 'react-i18next';
import './ExecuteRail.css';
import { useSlideKnob } from './useSlideKnob.js';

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

/**
 * Slide-to-execute rail. Quiet until the form is filled in; then the knob can be dragged (or just clicked).
 * It's meant to feel physical: the knob trails your finger a touch and leans into the pull, springs back
 * with a little bounce if you let go early, leaves a trail of dots behind it, and (on phones that can)
 * ticks with a tiny vibration every quarter of the way and buzzes when it lands.
 */
export default function ExecuteRail({ armed, booting, onSlideComplete }) {
  const { t } = useTranslation();
  const { railRef, knobRef, pct, knobProps } = useSlideKnob({ armed, booting, onSlideComplete });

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
        {...knobProps}
      >
        <span>{t(booting ? 'signUp.running' : 'signUp.execute')}</span>
        <span className="rail__grip" aria-hidden="true"><i /><i /><i /></span>
      </button>
    </div>
  );
}
