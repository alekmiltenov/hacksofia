import { Router } from 'express';
import { db } from '../../lib/db.js';
import { requireNoBody } from '../../lib/require-no-body.js';
import { getSofiaDay } from '../../lib/sofia-day.js';
import { getSourceGroup } from '../../lib/visit-source.js';
import { statisticsQuery } from '../../schemas/visits.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// Anybody can make up sources and places, so there can be thousands.
const MAX_ROWS = 100;

export const adminStatistics = Router();

adminStatistics.get('/', requireNoBody, async (req, res) => {
  const { days: dayCount } = statisticsQuery.parse(req.query);
  const today = getSofiaDay(new Date()).getTime();
  const firstDay = today - (dayCount - 1) * DAY_MS;
  const where = { day: { gte: new Date(firstDay) } };

  const [byDay, bySource, byPlace, bySection, interacted, onPhone] =
    await Promise.all([
      db.visit.groupBy({ by: ['day', 'hasSignedUp'], where, _count: true }),
      db.visit.groupBy({ by: ['source', 'hasSignedUp'], where, _count: true }),
      db.visit.groupBy({ by: ['country', 'city'], where, _count: true }),
      db.sectionTime.groupBy({
        by: ['section'],
        where,
        _count: true,
        _sum: { seconds: true },
      }),
      db.visit.count({ where: { ...where, hasInteracted: true } }),
      db.visit.count({ where: { ...where, isOnPhone: true } }),
    ]);

  const visitors = sum(byDay.map((group) => group._count));
  const sections = bySection.map(({ section, _count, _sum }) => ({
    section,
    visitors: _count,
    seconds: _sum.seconds ?? 0,
  }));
  const totalSeconds = sum(sections.map(({ seconds }) => seconds));

  return res.json({
    statistics: {
      visitors,
      interacted,
      sawSignUp:
        sections.find(({ section }) => section === 'signUp')?.visitors ?? 0,
      signUps: countVisitors(byDay).signUps,
      onPhone,
      averageSeconds: visitors && Math.round(totalSeconds / visitors),
      days: Array.from({ length: dayCount }, (_, index) => {
        const day = firstDay + index * DAY_MS;
        return {
          day: new Date(day).toISOString().slice(0, 10),
          ...countVisitors(
            byDay.filter((group) => group.day.getTime() === day),
          ),
        };
      }),
      sources: [...Map.groupBy(bySource, ({ source }) => source)]
        .map(([source, groups]) => ({
          source,
          group: getSourceGroup(source),
          ...countVisitors(groups),
        }))
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, MAX_ROWS),
      places: byPlace
        .map(({ country, city, _count }) => ({
          country,
          city,
          visitors: _count,
        }))
        .sort((a, b) => b.visitors - a.visitors)
        .slice(0, MAX_ROWS),
      sections: sections
        .map(({ section, visitors, seconds }) => ({
          section,
          visitors,
          averageSeconds: Math.round(seconds / visitors),
        }))
        .sort((a, b) => b.averageSeconds - a.averageSeconds),
    },
  });
});

function countVisitors(groups: { hasSignedUp: boolean; _count: number }[]) {
  const signedUp = groups.filter(({ hasSignedUp }) => hasSignedUp);
  return {
    visitors: sum(groups.map(({ _count }) => _count)),
    signUps: sum(signedUp.map(({ _count }) => _count)),
  };
}

function sum(numbers: number[]) {
  return numbers.reduce((total, number) => total + number, 0);
}
