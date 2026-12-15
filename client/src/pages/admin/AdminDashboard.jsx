import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PARTICIPANTS_CSV_URL, TEAMS_CSV_URL, getIncompleteTeams, listTeams, listUsers, runSnapshot } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, formatDate, formatNumber } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Skeleton from '../../ui/Skeleton.jsx';
import Spinner from '../../ui/Spinner.jsx';
import './AdminDashboard.css';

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
      <SnapshotSection />
    </>
  );
}

function SnapshotSection() {
  const { t } = useTranslation();
  const [isConfirming, setIsConfirming] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState(null);

  async function takeSnapshot() {
    setIsRunning(true);
    setError(null);
    try {
      setSnapshot(await runSnapshot());
    } catch (caught) {
      setSnapshot(null);
      setError(caught);
    }
    setIsConfirming(false);
    setIsRunning(false);
  }

  return (
    <Section title={t('admin.dashboard.snapshotTitle')}>
      <p className="admin__note">{t('admin.dashboard.snapshotText')}</p>
      <div className="admin__buttons">
        <Button loading={isRunning} onClick={() => setIsConfirming(true)}>
          {t('admin.dashboard.runSnapshot')}
        </Button>
      </div>
      {error && (
        <Alert tone="error" className="admin-dashboard__result" dismissLabel={t('common.dismiss')} onDismiss={() => setError(null)}>
          {errorMessage(error.code)}
        </Alert>
      )}
      {snapshot && <SnapshotResult snapshot={snapshot} />}
      <ConfirmDialog
        open={isConfirming}
        title={t('admin.dashboard.snapshotConfirmTitle')}
        confirmLabel={t('admin.dashboard.runSnapshot')}
        cancelLabel={t('admin.resource.cancel')}
        loading={isRunning}
        onConfirm={takeSnapshot}
        onCancel={() => !isRunning && setIsConfirming(false)}
      >
        <p>{t('admin.dashboard.snapshotConfirmText')}</p>
      </ConfirmDialog>
    </Section>
  );
}

function SnapshotResult({ snapshot }) {
  const { t } = useTranslation();
  const deadline = formatDate(snapshot.deadline, { dateStyle: 'medium', timeStyle: 'short' });
  const summary = [
    t('admin.dashboard.snapshotRecorded', { count: snapshot.recorded }),
    snapshot.withoutRepo > 0 && t('admin.dashboard.snapshotWithoutRepo', { count: snapshot.withoutRepo }),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card className="admin-dashboard__result admin__card" role="status">
      <p className="admin-dashboard__summary">{summary}</p>
      {deadline && <p className="admin__card-text">{t('admin.dashboard.snapshotDeadline', { date: deadline })}</p>}
      {snapshot.failed.length > 0 && (
        <>
          <h3 className="admin__subtitle">{t('admin.dashboard.snapshotFailed', { count: snapshot.failed.length })}</h3>
          <ul className="admin-dashboard__failed">
            {snapshot.failed.map((team) => (
              <li key={team.teamId} className="admin-dashboard__failed-item">
                <span className="admin-dashboard__team">{team.name}</span>
                <Badge tone={team.reason === 'rate_limited' ? 'warning' : 'danger'}>
                  {t(`admin.dashboard.snapshotReasons.${team.reason}`, team.reason)}
                </Badge>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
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
