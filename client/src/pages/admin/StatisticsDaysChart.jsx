import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate, formatNumber } from '../../i18n/format.js';
import Table from '../../ui/Table.jsx';

const SHORT_DATE = { day: 'numeric', month: 'short' };

// Visitors per day as thin bars. The bars are for the eye: the chart is one tab stop (← → Home End pick a day, the
// sentence above it says what that day had), and screen readers get the same numbers as a table.
export default function StatisticsDaysChart({ days }) {
  const { t } = useTranslation();
  const [pickedIndex, setPickedIndex] = useState(null);
  const busiestIndex = days.reduce((best, day, i) => (day.visitors > days[best].visitors ? i : best), 0);
  const mostVisitors = days[busiestIndex].visitors;
  const shownIndex = pickedIndex ?? busiestIndex;
  const shown = days[shownIndex];

  // On the whole chart: with 90 days on a phone a bar is thinner than a finger, and a touch stays with the bar it began on
  function pickUnderPointer(event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    const index = Math.floor(((event.clientX - left) / width) * days.length);
    setPickedIndex(Math.min(Math.max(index, 0), days.length - 1));
  }

  function onKeyDown(event) {
    const last = days.length - 1;
    const next = { ArrowLeft: Math.max(shownIndex - 1, 0), ArrowRight: Math.min(shownIndex + 1, last), Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPickedIndex(next);
  }

  return (
    <figure className="admin-statistics__days">
      <figcaption className="admin-statistics__reading" aria-live="polite">
        {pickedIndex === null
          ? t('admin.statistics.days.busiest', {
              day: formatDate(shown.day, SHORT_DATE),
              visitors: t('admin.statistics.days.visitorsCount', { count: shown.visitors }),
            })
          : t('admin.statistics.days.reading', {
              day: formatDate(shown.day, SHORT_DATE),
              visitors: t('admin.statistics.days.visitorsCount', { count: shown.visitors }),
              signUps: t('admin.statistics.days.signUpsCount', { count: shown.signUps }),
            })}
      </figcaption>
      <div
        className="admin-statistics__chart"
        role="group"
        tabIndex={0}
        aria-label={t('admin.statistics.days.label')}
        onKeyDown={onKeyDown}
        onPointerDown={pickUnderPointer}
        onPointerMove={pickUnderPointer}
      >
        {days.map((day, i) => (
          <span key={day.day} className="admin-statistics__column" aria-hidden="true">
            {day.visitors > 0 && (
              <span
                className={`admin-statistics__column-bar${pickedIndex === null || i === pickedIndex ? '' : ' admin-statistics__column-bar--dim'}`}
                style={{ height: `${(day.visitors / mostVisitors) * 100}%` }}
              />
            )}
          </span>
        ))}
      </div>
      <p className="admin-statistics__dates" aria-hidden="true">
        <span>{formatDate(days[0].day, SHORT_DATE)}</span>
        <span>{formatDate(days.at(-1).day, SHORT_DATE)}</span>
      </p>
      <p className="admin-statistics__detail">{t('admin.statistics.days.hint')}</p>
      <div className="visually-hidden">
        <Table
          caption={t('admin.statistics.days.title')}
          rowKey="day"
          columns={[
            { key: 'day', label: t('admin.statistics.days.day'), render: (day) => formatDate(day.day) },
            { key: 'visitors', label: t('admin.statistics.days.visitors'), render: (day) => formatNumber(day.visitors) },
            { key: 'signUps', label: t('admin.statistics.days.signUps'), render: (day) => formatNumber(day.signUps) },
          ]}
          rows={days}
        />
      </div>
    </figure>
  );
}
