import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { listTeams } from '../api/hackathonApi.js';
import { USE_MOCK_DATA } from '../api/client.js';
import TeamCard from '../components/TeamCard.jsx';
import { useApi } from '../hooks/useApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import { errorMessage, formatNumber, localized } from '../i18n/format.js';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Spinner from '../ui/Spinner.jsx';
import TeamViews from './teams/TeamViews.jsx';
import './TeamsPage.css';

// All teams as cards, with filters (by track once there are tracks; until then ALL / WANTED). (The home page shows a short departure-board version.)

export default function TeamsPage() {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const { data: teams, error, loading } = useApi(listTeams, [attempt]);
  const [filter, setFilter] = useState('ALL');
  const { trackNames } = useEventContent();
  const { user, team } = useSession();
  const [params] = useSearchParams();
  const isPeopleView = params.get('view') === 'people';
  const filters = [
    { value: 'ALL', label: t('teams.all') },
    ...trackNames.map((track) => ({ value: track.nameBg, label: localized(track, 'name').toUpperCase() })),
    { value: 'WANTED', label: t('teams.wanted') },
  ];

  const visible = (teams ?? []).filter((team) => {
    if (filter === 'ALL') return true;
    if (filter === 'WANTED') return team.size > team.members.length;
    return team.track?.nameBg === filter;
  });

  return (
    <section className="section teams ink-block" aria-label={t('teams.label')}>
      <div className="container">
        <PageHeader
          eyebrow={<><b>{teams ? formatNumber(teams.length) : error ? '–' : '…'}</b> {t('teams.registered', { count: teams?.length ?? 0 })}</>}
          title={t('teams.title')}
          actions={(
            <>
              {user && !team && <Button variant="dark" size="s" to="/teams/new">{t('teams.create')}</Button>}
              {!isPeopleView && (
                <div className="teams__filters" role="group" aria-label={t('teams.filter')}>
                  {filters.map(({ value, label }) => (
                    <Button key={value} variant="chip" size="s" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</Button>
                  ))}
                </div>
              )}
            </>
          )}
        />

        <TeamViews>
          {USE_MOCK_DATA && <p className="teams__status font-mono">{t('teams.exampleData')}</p>}
          {loading && <p className="teams__status font-mono" role="status"><Spinner label={null} size="s" /> {t('teams.loading')}</p>}
          {error && <ErrorState title={t('teams.loadFailed')} onRetry={() => setAttempt(attempt + 1)} retryLabel={t('common.retry')}>{errorMessage(error.code)}</ErrorState>}
          {!loading && !error && visible.length === 0 && <EmptyState title={t(emptyMessageKey(teams.length, filter))} />}

          <div className="teams__grid">
            {visible.map((team) => (
              <TeamCard key={team.id} team={team} number={teams.indexOf(team) + 1} />
            ))}
          </div>
        </TeamViews>
      </div>
    </section>
  );
}

function emptyMessageKey(teamCount, filter) {
  if (teamCount === 0) return 'teams.empty';
  if (filter === 'WANTED') return 'teams.noOpenSeats';
  return 'teams.noneOnTrack';
}
