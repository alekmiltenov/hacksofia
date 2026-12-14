import Section from '../../ui/Section.jsx';
import Demo from './Demo.jsx';

const TYPE = [
  { token: '--type-display-xl', kind: 'display', sample: 'HackSofia' },
  { token: '--type-display-l', kind: 'display', sample: 'Find a team' },
  { token: '--type-display-m', kind: 'display', sample: 'Join requests' },
  { token: '--type-display-s', kind: 'display', sample: 'Null Pointers' },
  { token: '--type-body-l', kind: 'body', sample: 'A lead line under a page title.' },
  { token: '--type-body', kind: 'body', sample: 'Body text in Inter, for everything people read.' },
  { token: '--type-body-s', kind: 'body', sample: 'Hints, table cells and small print.' },
  { token: '--type-label', kind: 'mono', sample: 'Eyebrows · labels · tabs' },
  { token: '--type-label-s', kind: 'mono', sample: 'Stamps · meta · table heads' },
];
const THEME_COLOURS = ['--accent', '--accent-2', '--black', '--white', '--surface', '--line-2', '--text-3'];
const STATUS_COLOURS = ['--info', '--success', '--warning', '--danger'];
const SPACES = [1, 2, 3, 4, 5, 6, 7, 8];
const SHADOWS = ['s', 'm', 'l', 'xl'];

// The tokens of src/styles/tokens.css and the theme colours of global.css, live in the current theme.
export default function TokensDemo({ number }) {
  return (
    <Section eyebrow={number} title="Tokens">
      <div className="sg-type">
        {TYPE.map(({ token, kind, sample }) => (
          <div key={token} className="sg-type__row">
            <span className="sg-demo__label">{token}</span>
            <p className={`sg-type__${kind}`} style={{ fontSize: `var(${token})` }}>{sample}</p>
          </div>
        ))}
      </div>
      <Demo label="Theme colours">
        {THEME_COLOURS.map((name) => <Swatch key={name} name={name} />)}
      </Demo>
      <Demo label="Status colours">
        {STATUS_COLOURS.map((name) => <Swatch key={name} name={name} />)}
      </Demo>
      <Demo label="Spacing" column>
        {SPACES.map((step) => (
          <span key={step} className="sg-space" style={{ width: `var(--space-${step})` }} title={`--space-${step}`} />
        ))}
      </Demo>
      <Demo label="Offset shadows">
        {SHADOWS.map((size) => (
          <span key={size} className="sg-shadow" style={{ boxShadow: `var(--shadow-${size}) var(--accent-2)` }}>--shadow-{size}</span>
        ))}
      </Demo>
    </Section>
  );
}

function Swatch({ name }) {
  return (
    <span className="sg-swatch">
      <span style={{ background: `var(${name})` }} />
      {name}
    </span>
  );
}
