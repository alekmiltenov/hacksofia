import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PARTICIPANTS_CSV_URL, TEAMS_CSV_URL, getIncompleteTeams, listParticipants, listTeams, runSnapshot } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, formatNumber } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Section from '../../ui/Section.jsx';
import Skeleton from '../../ui/Skeleton.jsx';
import Spinner from '../../ui/Spinner.jsx';

const COUNT_KEYS = ['participants', 'completeProfiles', 'teams', 'teamless', 'incompleteTeams'];

export default function AdminDashboard() {
  const { t } = useTranslation();
  const { data: counts, error, loading, reload } = useApi(loadCounts, []);

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.dashboard.title')} description={t('admin.dashboard.description')} />
      {error ? (
        <ErrorState title={t('admin.dashboard.loadFailed')} onRetry={reload}>
          {errorMessage(error.code)}
        </ErrorState>
      ) : (
        <>
          {loading && <Spinner className="visually-hidden" />}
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
        <Button onClick={() => setIsConfirming(true)}>
          {t('admin.dashboard.runSnapshot')}
        </Button>
      </div>
      {error && (
        <Alert tone="error" className="admin__snapshot-result">
          {errorMessage(error.code)}
        </Alert>
      )}
      {snapshot && <SnapshotResult snapshot={snapshot} />}
      <ConfirmDialog
        open={isConfirming}
        title={t('admin.dashboard.snapshotConfirmTitle')}
        confirmLabel={t('admin.dashboard.runSnapshot')}
        loading={isRunning}
        onConfirm={takeSnapshot}
        onCancel={() => setIsConfirming(false)}
      >
        <p>{t('admin.dashboard.snapshotConfirmText')}</p>
      </ConfirmDialog>
    </Section>
  );
}

function SnapshotResult({ snapshot }) {
  const { t } = useTranslation();
  return (
    <Card className="admin__snapshot-result admin__card" role="status">
      <p className="admin__card-title">
        {t('admin.dashboard.snapshotRecorded', { count: snapshot.recorded })} ·{' '}
        {t('admin.dashboard.snapshotWithoutRepo', { count: snapshot.withoutRepo })}
      </p>
      {snapshot.replaced.length > 0 && (
        <p className="admin__card-text">{t('admin.dashboard.snapshotReplaced', { count: snapshot.replaced.length })}</p>
      )}
      {snapshot.failed.length > 0 && (
        <>
          <h3 className="admin__subtitle">{t('admin.dashboard.snapshotFailed', { count: snapshot.failed.length })}</h3>
          <ul className="admin__cards">
            {snapshot.failed.map((team) => (
              <li key={team.teamId} className="admin__card-text">
                {team.name}: {t(`admin.log.reasons.${team.reason}`)}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

async function loadCounts() {
  const [participants, teams, incomplete] = await Promise.all([listParticipants(), listTeams(), getIncompleteTeams()]);
  return {
    participants: participants.length,
    completeProfiles: participants.filter((participant) => participant.isProfileComplete).length,
    teams: teams.length,
    teamless: incomplete.teamlessParticipants.length,
    incompleteTeams: incomplete.teams.length,
  };
}
