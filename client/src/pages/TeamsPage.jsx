import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listTeams } from '../api/hackathonApi.js';
import { USE_MOCK_DATA } from '../api/client.js';
import TeamCard from '../components/TeamCard.jsx';
import { useApi } from '../hooks/useApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { errorMessage, formatNumber, localized } from '../i18n/format.js';
import './TeamsPage.css';

// All teams as cards, with filters (by track once there are tracks; until then ALL / WANTED). (The home page shows a short departure-board version.)

export default function TeamsPage() {
  const { t } = useTranslation();
  const { data: teams, error, loading } = useApi(listTeams, []);
  const [filter, setFilter] = useState('ALL');
  const { trackNames } = useEventContent();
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
        <div className="section-head">
          <div>
            <div className="eyebrow teams__eyebrow"><b>{teams ? formatNumber(teams.length) : error ? '–' : '…'}</b>{t('teams.registered', { count: teams?.length ?? 0 })}</div>
            <h1 className="section-title font-display">{t('teams.title')}</h1>
          </div>
          <div className="teams__filters font-mono" role="group" aria-label={t('teams.filter')}>
            {filters.map(({ value, label }) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>
            ))}
          </div>
        </div>

        {USE_MOCK_DATA && <p className="teams__status font-mono">{t('teams.exampleData')}</p>}
        {loading && <p className="teams__status font-mono">{t('teams.loading')}</p>}
        {error && <p className="teams__status font-mono" role="alert">{t('teams.loadFailed')} {errorMessage(error.code)}</p>}
        {!loading && !error && visible.length === 0 && <p className="teams__status font-mono">{t(emptyMessageKey(teams.length, filter))}</p>}

        <div className="teams__grid">
          {visible.map((team) => (
            <TeamCard key={team.id} team={team} number={teams.indexOf(team) + 1} />
          ))}
        </div>
      </div>
    </section>
  );
}

function emptyMessageKey(teamCount, filter) {
  if (teamCount === 0) return 'teams.empty';
  if (filter === 'WANTED') return 'teams.noOpenSeats';
  return 'teams.noneOnTrack';
}
