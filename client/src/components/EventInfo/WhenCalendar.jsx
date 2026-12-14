import { useEffect, useState } from 'react';
import { EVENT } from '../../config.js';
import { prefersReducedMotion } from '../../utils/seeded.js';
import ScrambleText from '../ScrambleText.jsx';
import './WhenCalendar.css';

const MONTH_NAMES = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FIRST_FLIP_MS = 380; // wait after scrolling into view
// Earlier months to flip through (oldest first): fast at the start, slowing down into the event month.
const FLIPS = [
  { offset: -6, flipMs: 260, nextMs: 190 },
  { offset: -5, flipMs: 310, nextMs: 230 },
  { offset: -4, flipMs: 380, nextMs: 300 },
  { offset: -3, flipMs: 470, nextMs: 410 },
  { offset: -2, flipMs: 600, nextMs: 580 },
  { offset: -1, flipMs: 780, nextMs: 0 },
];

/** A month as calendar cells, Monday first: null for the blanks before day 1. */
function monthCells(year, month) {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
}

// Precompute static sheets and cells once (last in DOM = on top).
const SHEETS = [...FLIPS, { offset: 0, flipMs: 0, nextMs: 0 }].map((step, index) => {
  const d = new Date(EVENT.calendar.year, EVENT.calendar.month - 1 + step.offset, 1);
  return {
    key: step.offset,
    index,
    year: d.getFullYear(),
    month: d.getMonth(),
    flipMs: step.flipMs,
    cells: monthCells(d.getFullYear(), d.getMonth()),
  };
});
const DOM_SHEETS = [...SHEETS].reverse();
const TOTAL_FLIPS = FLIPS.length;

// WHEN: a tear-off calendar. Six earlier months sit on top and flip away fast at first, then
// slow down as they land on the event month; the big year above ticks over as December goes.
export default function WhenCalendar({ play }) {
  const [flipped, setFlipped] = useState(0);

  useEffect(() => {
    if (!play) return undefined;
    if (prefersReducedMotion()) {
      setFlipped(TOTAL_FLIPS);
      return undefined;
    }
    let elapsed = FIRST_FLIP_MS;
    const timers = FLIPS.map((step, i) => {
      const id = setTimeout(() => setFlipped(i + 1), elapsed);
      elapsed += step.nextMs;
      return id;
    });
    return () => timers.forEach(clearTimeout);
  }, [play]);

  const top = SHEETS[Math.min(flipped, TOTAL_FLIPS)];
  const done = flipped === TOTAL_FLIPS;

  return (
    <div className={`cal${done ? ' cal--done' : ''}`}>
      <span className="facts__label font-mono">WHEN</span>
      <ScrambleText key={top.year} as="strong" className="cal__year font-display" text={String(top.year)} play={play} />
      <div className="cal__pad" aria-label={`${MONTH_NAMES[EVENT.calendar.month - 1]} ${EVENT.calendar.year}`}>
        {DOM_SHEETS.map((sheet) => {
          const gone = sheet.index < flipped;
          const isEvent = sheet.index === TOTAL_FLIPS;
          return (
            <div
              key={sheet.key}
              className={`cal__sheet${gone ? ' cal__sheet--gone' : ''}${isEvent ? ' cal__sheet--event' : ''}`}
              style={{ zIndex: SHEETS.length - sheet.index, '--flip-ms': `${sheet.flipMs}ms` }}
              aria-hidden={!isEvent}
            >
              <div className="cal__rings" aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <i key={k} />)}</div>
              <div className="cal__head font-display">
                <span>{MONTH_NAMES[sheet.month]}</span>
                <span className="cal__head-year">{sheet.year}</span>
              </div>
              <div className="cal__week font-mono" aria-hidden="true">{WEEK.map((d, k) => <span key={k}>{d}</span>)}</div>
              <div className="cal__days font-display">
                {sheet.cells.map((day, k) => (
                  <span key={k} className={day ? (k % 7 > 4 ? 'cal__day cal__day--weekend' : 'cal__day') : 'cal__blank'} style={{ '--i': k }}>
                    {day ?? ''}
                  </span>
                ))}
              </div>
              {isEvent && <div className="cal__foot font-mono">{EVENT.name} · {EVENT.durationHours}H</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
