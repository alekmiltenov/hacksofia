import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { THEMES } from '../config.js';
import { useTheme } from '../hooks/useTheme.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import { gradientCss, isAnimated, themeConfigLine, isLightPage, WHITE, BLACK } from '../utils/theme.js';
import './ThemePicker.css';

// Floating "COLOUR" button in the corner, for trying out colour themes.
// To hide it on the live site, remove <ThemePicker /> from Layout.jsx (the first theme in config.js is then used).

const GROUPS = [
  { key: 'solid', themes: THEMES.filter((t) => t.style === 'solid') },
  { key: 'gradient', themes: THEMES.filter((t) => t.style === 'gradient' && !t.animated) },
  { key: 'mono', themes: THEMES.filter((t) => t.style === 'mono') },
];

const CUSTOM_STYLES = [
  { style: 'solid', animated: false },
  { style: 'gradient', animated: false },
];

/** How a theme looks as a round swatch. */
function swatchBackground(theme) {
  const [first, second = first] = theme.colors;
  if (theme.style === 'duo') return `linear-gradient(135deg, ${first} 50%, ${second} 50%)`;
  if (theme.style === 'gradient') return gradientCss(theme.colors, '135deg');
  if (theme.style === 'mono') {
    const paper = isLightPage(theme) ? WHITE : BLACK;
    return theme.mix === 'mixed'
      ? `linear-gradient(135deg, ${paper} 60%, ${first} 60%)` // mostly page, some ink
      : `radial-gradient(circle, ${first} 0 30%, ${paper} 32%)`; // ink dot on paper
  }
  return first;
}

export default function ThemePicker() {
  const { t } = useTranslation();
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const toggleRef = useRef(null);

  const pickTheme = (next) => setTheme((cur) => (cur.banner ? { ...next, banner: cur.banner } : next));
  const setBanner = (banner) => setTheme((cur) => {
    const { banner: _, ...rest } = cur;
    return banner ? { ...rest, banner } : rest;
  });
  const closeOnEscape = (e) => {
    if (e.key !== 'Escape' || !open) return;
    setOpen(false);
    toggleRef.current.focus();
  };

  return (
    <div className={`theme-picker font-mono${open ? ' theme-picker--open' : ''}`} onKeyDown={closeOnEscape}>
      {open && (
        <Card className="theme-picker__panel" role="group" aria-label={t('themePicker.label')}>
          <div className="theme-picker__now">
            <span className="theme-picker__label">{t('themePicker.now')}</span>
            <b>{t(`themePicker.names.${theme.name}`, theme.name).toUpperCase()}</b>
          </div>

          {GROUPS.map((group) => (
            <section key={group.key} className="theme-picker__group">
              <span className="theme-picker__label">{t(`themePicker.groups.${group.key}`)}</span>
              <div className="theme-picker__swatches">
                {group.themes.map((option) => (
                  <Swatch key={option.name} theme={option} selected={option.name === theme.name} onPick={pickTheme} />
                ))}
              </div>
            </section>
          ))}

          <BannerPicker banner={theme.banner} onChange={setBanner} />
          <CustomTheme theme={theme} onChange={pickTheme} />
          <CopyButton theme={theme} />
        </Card>
      )}
      <Button
        ref={toggleRef}
        variant="chip"
        size="s"
        className="theme-picker__toggle"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span
          className={`theme-picker__dot${isAnimated(theme) ? ' theme-picker__flow' : ''}`}
          style={{ background: swatchBackground(theme) }}
          aria-hidden="true"
        />
        {t('themePicker.toggle')}
      </Button>
    </div>
  );
}

function Swatch({ theme, selected, onPick }) {
  const { t } = useTranslation();
  const name = t(`themePicker.names.${theme.name}`, theme.name);
  return (
    <button
      type="button"
      className={`theme-picker__swatch${theme.animated ? ' theme-picker__flow' : ''}`}
      style={{ background: swatchBackground(theme) }}
      title={name}
      aria-label={name}
      aria-pressed={selected}
      onClick={() => onPick(theme)}
    />
  );
}

/** Separate banner colour override: Auto (follows theme), White, Black, or any custom hex. */
function BannerPicker({ banner, onChange }) {
  const { t } = useTranslation();
  const current = banner?.toUpperCase();
  return (
    <section className="theme-picker__group">
      <span className="theme-picker__label">{t('themePicker.banner')}</span>
      <div className="theme-picker__banner">
        <Button variant="chip" size="s" aria-pressed={!banner} onClick={() => onChange(null)}>{t('themePicker.auto')}</Button>
        <button
          type="button"
          className="theme-picker__swatch"
          style={{ background: WHITE }}
          title={t('themePicker.whiteBanner')}
          aria-label={t('themePicker.whiteBanner')}
          aria-pressed={current === WHITE}
          onClick={() => onChange(WHITE)}
        />
        <button
          type="button"
          className="theme-picker__swatch"
          style={{ background: BLACK }}
          title={t('themePicker.blackBanner')}
          aria-label={t('themePicker.blackBanner')}
          aria-pressed={current === BLACK}
          onClick={() => onChange(BLACK)}
        />
        <ColourInput label={t('themePicker.customBanner')} value={banner ?? BLACK} onChange={onChange} />
      </div>
    </section>
  );
}

/** Build your own: two colours + how to use them. */
function CustomTheme({ theme, onChange }) {
  const { t } = useTranslation();
  const [colorA, colorB] = [theme.colors[0], theme.colors[1] ?? theme.colors[0]];
  const activeStyle = CUSTOM_STYLES.find((s) => s.style === theme.style && s.animated === Boolean(theme.animated)) ?? CUSTOM_STYLES[0];

  const update = ({ a = colorA, b = colorB, style = activeStyle }) =>
    onChange({
      name: 'Custom',
      style: style.style,
      ...(style.animated && { animated: true }),
      colors: style.style === 'solid' ? [a] : [a, b],
    });

  return (
    <section className="theme-picker__group">
      <span className="theme-picker__label">{t('themePicker.makeYourOwn')}</span>
      <div className="theme-picker__custom">
        <ColourInput label={t('themePicker.colour', { number: 1 })} value={colorA} onChange={(a) => update({ a })} />
        <ColourInput label={t('themePicker.colour', { number: 2 })} value={colorB} onChange={(b) => update({ b })} />
        <div className="theme-picker__styles">
          {CUSTOM_STYLES.map((style) => (
            <Button
              key={style.style}
              variant="chip"
              size="s"
              aria-pressed={theme.name === 'Custom' && style === activeStyle}
              onClick={() => update({ style })}
            >
              {t(`themePicker.styles.${style.style}`)}
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}

function ColourInput({ label, value, onChange }) {
  return (
    <label className="theme-picker__colour" style={{ background: value }} title={label}>
      <input type="color" value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />
    </label>
  );
}

/** Copies the config.js line for the current theme, so it can be made the default. */
function CopyButton({ theme }) {
  const { t } = useTranslation();
  const [status, setStatus] = useState(''); // '' | copied | blocked
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(themeConfigLine(theme));
      setStatus('copied');
    } catch {
      setStatus('blocked');
    }
    setTimeout(() => setStatus(''), 1600);
  };
  return (
    <Button variant="chip" size="s" onClick={copy} title={t('themePicker.copyHint')}>
      {t(`themePicker.${status || 'copy'}`)}
    </Button>
  );
}
