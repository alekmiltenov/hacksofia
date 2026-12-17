import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getStatistics } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, formatNumber } from '../../i18n/format.js';
import Card from '../../ui/Card.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Select from '../../ui/Select.jsx';
import Skeleton from '../../ui/Skeleton.jsx';
import Spinner from '../../ui/Spinner.jsx';
import StatisticsBars from './StatisticsBars.jsx';
import StatisticsDaysChart from './StatisticsDaysChart.jsx';
import { formatSeconds, formatShare, placeName } from './statisticsFormat.js';
import './AdminStatistics.css';

const PERIODS = [7, 30, 90]; // server/API.md, GET /api/admin/statistics
const COUNT_KEYS = ['visitors', 'interacted', 'sawSignUp', 'signUps', 'onPhone'];
const GROUPS = ['search', 'ai', 'social', 'direct', 'other'];

export default function AdminStatisticsPage() {
  const { t } = useTranslation();
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useApi(() => getStatistics(days), [days]);
  const statistics = loading ? null : data; // the numbers of another period would stand under the new one's name

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.statistics.title')} description={t('admin.statistics.description')} />
      <Field label={t('admin.statistics.period')} className="admin-statistics__period">
        <Select
          options={PERIODS.map((period) => ({ value: period, label: t('admin.statistics.lastDays', { count: period }) }))}
          value={days}
          onChange={(event) => setDays(Number(event.target.value))}
        />
      </Field>
      {error ? (
        <ErrorState title={t('admin.statistics.loadFailed')} onRetry={reload}>
          {errorMessage(error.code)}
        </ErrorState>
      ) : statistics?.visitors === 0 ? (
        <EmptyState title={t('admin.statistics.noVisits')}>{t('admin.statistics.noVisitsText')}</EmptyState>
      ) : (
        <>
          {loading && <Spinner className="visually-hidden" />}
          <dl className="admin__stats admin-statistics__stats">
            {COUNT_KEYS.map((key) => (
              <Card key={key} className="admin__stat">
                <dt className="admin__stat-label">{t(`admin.statistics.${key}`)}</dt>
                <dd className="admin__stat-value">{statistics ? formatNumber(statistics[key]) : <Skeleton width="2ch" />}</dd>
                <dd className="admin-statistics__detail">
                  {key === 'visitors' ? t('admin.statistics.oncePerDay') : statistics ? formatShare(statistics[key], statistics.visitors) : <Skeleton width="12ch" />}
                </dd>
              </Card>
            ))}
            <Card className="admin__stat">
              <dt className="admin__stat-label">{t('admin.statistics.averageTime')}</dt>
              <dd className="admin__stat-value admin-statistics__time">
                {statistics ? formatSeconds(statistics.averageSeconds) : <Skeleton width="4ch" />}
              </dd>
              <dd className="admin-statistics__detail">{t('admin.statistics.perVisitor')}</dd>
            </Card>
          </dl>
          {statistics && <Charts statistics={statistics} />}
          <p className="admin__note">{t('admin.statistics.note')}</p>
        </>
      )}
    </>
  );
}

function Charts({ statistics }) {
  const { t } = useTranslation();
  const groups = GROUPS.map((group) => {
    const inGroup = statistics.sources.filter((row) => row.group === group);
    const visitors = inGroup.reduce((total, row) => total + row.visitors, 0);
    return {
      key: group,
      label: t(`admin.statistics.groups.${group}`),
      valueText: formatNumber(visitors),
      detail: formatShare(visitors, statistics.visitors),
      value: visitors,
    };
  });
  const sources = statistics.sources.map((row) => ({
    key: `${row.group}-${row.source}`,
    label: row.group === 'direct' ? t('admin.statistics.sources.direct') : row.source,
    valueText: formatNumber(row.visitors),
    detail: t('admin.statistics.days.signUpsCount', { count: row.signUps }),
    value: row.visitors,
  }));
  const places = statistics.places.map((row) => ({
    key: `${row.country}-${row.city}`,
    label: placeName(row),
    valueText: formatNumber(row.visitors),
    value: row.visitors,
  }));
  const sections = statistics.sections.map((row) => ({
    key: row.section,
    label: t(`admin.statistics.sections.names.${row.section}`),
    valueText: formatSeconds(row.averageSeconds),
    detail: t('admin.statistics.days.visitorsCount', { count: row.visitors }),
    value: row.averageSeconds,
  }));

  return (
    <>
      <Section title={t('admin.statistics.days.title')} className="admin-statistics__section">
        <Card>
          <StatisticsDaysChart days={statistics.days} />
        </Card>
      </Section>
      <div className="admin-statistics__lists">
        {[
          ['groups', groups],
          ['sources', sources],
          ['places', places],
          ['sections', sections],
        ].map(([key, rows]) => (
          <Section key={key} title={t(`admin.statistics.${key}.title`)}>
            <Card>{rows.length > 0 ? <StatisticsBars rows={rows} /> : <p className="admin__note">{t('admin.statistics.empty')}</p>}</Card>
          </Section>
        ))}
      </div>
    </>
  );
}
