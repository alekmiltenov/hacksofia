import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PARTICIPANTS_CSV_URL, TEAMS_CSV_URL, getIncompleteTeams, listTeams, listUsers } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, formatNumber } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Skeleton from '../../ui/Skeleton.jsx';
import Spinner from '../../ui/Spinner.jsx';

const COUNT_KEYS = ['users', 'completeProfiles', 'teams', 'teamless', 'incompleteTeams'];

export default function AdminDashboard() {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const { data: counts, error, loading } = useApi(loadCounts, [attempt]);

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.dashboard.title')} description={t('admin.dashboard.description')} />
      {error ? (
        <ErrorState title={t('admin.dashboard.loadFailed')} retryLabel={t('admin.retry')} onRetry={() => setAttempt(attempt + 1)}>
          {errorMessage(error.code)}
        </ErrorState>
      ) : (
        <>
          {loading && <Spinner label={t('admin.loading')} className="visually-hidden" />}
          <dl className="admin__stats">
            {COUNT_KEYS.map((key) => (
              <Card key={key} className="admin__stat">
                <dt className="admin__stat-label">{t(`admin.dashboard.${key}`)}</dt>
                <dd className="admin__stat-value">{counts ? formatNumber(counts[key]) : <Skeleton width="2ch" />}</dd>
              </Card>
            ))}
          </dl>
        </>
      )}
      <Section title={t('admin.dashboard.exports')}>
        <p className="admin__note">{t('admin.dashboard.exportsText')}</p>
        <div className="admin__buttons">
          <Button href={PARTICIPANTS_CSV_URL} download variant="outline">{t('admin.dashboard.participantsCsv')}</Button>
          <Button href={TEAMS_CSV_URL} download variant="outline">{t('admin.dashboard.teamsCsv')}</Button>
        </div>
      </Section>
    </>
  );
}

async function loadCounts() {
  const [users, teams, incomplete] = await Promise.all([listUsers(), listTeams(), getIncompleteTeams()]);
  return {
    users: users.length,
    completeProfiles: users.filter((user) => user.isProfileComplete).length,
    teams: teams.length,
    teamless: incomplete.teamlessParticipants.length,
    incompleteTeams: incomplete.teams.length,
  };
}
