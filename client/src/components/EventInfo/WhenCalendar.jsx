import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { EVENT } from '../../config.js';
import { useEventContent } from '../../hooks/useEventContent.jsx';
import { formatDate } from '../../i18n/format.js';
import { prefersReducedMotion } from '../../utils/motion.js';
import ScrambleText from '../ScrambleText.jsx';
import './WhenCalendar.css';

// month 0–11; the 15th is safely inside the month in every time zone
const monthName = (month) => formatDate(Date.UTC(2000, month, 15), { month: 'long' }).toUpperCase();
// Monday first: 1 January 2024 was a Monday
const weekLetters = () => Array.from({ length: 7 }, (_, i) => formatDate(Date.UTC(2024, 0, 1 + i), { weekday: 'narrow' }).toUpperCase());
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

/** The sheets that lead up to the event month, oldest first (month 1–12). */
function buildSheets({ year, month }) {
  return [...FLIPS, { offset: 0, flipMs: 0, nextMs: 0 }].map((step, index) => {
    const d = new Date(year, month - 1 + step.offset, 1);
    return {
      key: step.offset,
      index,
      year: d.getFullYear(),
      month: d.getMonth(),
      flipMs: step.flipMs,
      cells: monthCells(d.getFullYear(), d.getMonth()),
    };
  });
}

const TOTAL_FLIPS = FLIPS.length;

/** The box behind the event days, one piece per week row, as cell indexes. */
function eventRanges(cells, { firstDay, lastDay }) {
  const first = cells.indexOf(firstDay);
  const last = cells.indexOf(lastDay);
  const ranges = [];
  for (let from = first; from <= last; from += 7 - (from % 7)) {
    const to = Math.min(last, from + 6 - (from % 7));
    ranges.push({ from, to, isStart: from === first, isEnd: to === last });
  }
  return ranges;
}

// WHEN: a tear-off calendar. Six earlier months sit on top and flip away fast at first, then
// slow down as they land on the event month; the big year above ticks over as December goes.
export default function WhenCalendar({ play }) {
  const { t } = useTranslation();
  const [flipped, setFlipped] = useState(0);
  const { calendar, datesText } = useEventContent();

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

  if (!calendar) return <UndatedCalendar />;

  const sheets = buildSheets(calendar);
  const top = sheets[Math.min(flipped, TOTAL_FLIPS)];
  const done = flipped === TOTAL_FLIPS;

  const week = weekLetters();

  return (
    <div className={`cal${done ? ' cal--done' : ''}`}>
      <span className="facts__label font-mono">{t('when.label')}</span>
      <ScrambleText key={top.year} as="strong" className="cal__year font-display" text={String(top.year)} play={play} />
      <div className="cal__pad" role="group" aria-label={datesText}>
        {/* last in the DOM = on top */}
        {[...sheets].reverse().map((sheet) => {
          const gone = sheet.index < flipped;
          const isEvent = sheet.index === TOTAL_FLIPS;
          return (
            <div
              key={sheet.key}
              className={`cal__sheet${gone ? ' cal__sheet--gone' : ''}${isEvent ? ' cal__sheet--event' : ''}`}
              style={{ zIndex: sheets.length - sheet.index, '--flip-ms': `${sheet.flipMs}ms` }}
              aria-hidden={!isEvent}
            >
              <Rings />
              <div className="cal__head font-display">
                <span>{monthName(sheet.month)}</span>
                <span className="cal__head-year">{sheet.year}</span>
              </div>
              <div className="cal__week font-mono" aria-hidden="true">{week.map((d, k) => <span key={k}>{d}</span>)}</div>
              <div className="cal__days font-display">
                {isEvent && calendar.firstDay && eventRanges(sheet.cells, calendar).map(({ from, to, isStart, isEnd }) => (
                  <span
                    key={`range-${from}`}
                    className={`cal__range${isStart ? ' cal__range--start' : ''}${isEnd ? ' cal__range--end' : ''}`}
                    style={{ gridRow: `${Math.floor(from / 7) + 1} / span 1`, gridColumn: `${(from % 7) + 1} / ${(to % 7) + 2}`, '--i': from }}
                    aria-hidden="true"
                  />
                ))}
                {sheet.cells.map((day, k) => {
                  const isEventDay = isEvent && day >= calendar.firstDay && day <= calendar.lastDay;
                  return (
                    <span key={k} className={day ? `cal__day${k % 7 > 4 ? ' cal__day--weekend' : ''}${isEventDay ? ' cal__day--event' : ''}` : 'cal__blank'} style={{ '--i': k }}>
                      {day ?? ''}
                    </span>
                  );
                })}
              </div>
              {isEvent && <div className="cal__foot font-mono">{EVENT.name} · {t('event.hoursShort', { count: EVENT.durationHours })}</div>}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Until the dates are set: one blank page. */
function UndatedCalendar() {
  const { t } = useTranslation();
  return (
    <div className="cal cal--undated">
      <span className="facts__label font-mono">{t('when.label')}</span>
      <strong className="cal__year font-display" style={{ '--letters': t('when.tba').length }}>{t('when.tba')}</strong>
      <div className="cal__pad">
        <div className="cal__sheet cal__sheet--event">
          <Rings />
          <div className="cal__head font-display">{t('when.unset')}</div>
          <div className="cal__foot font-mono">{EVENT.name} · {t('event.hoursShort', { count: EVENT.durationHours })}</div>
        </div>
      </div>
    </div>
  );
}

function Rings() {
  return <div className="cal__rings" aria-hidden="true">{Array.from({ length: 7 }, (_, k) => <i key={k} />)}</div>;
}
