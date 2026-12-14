import { useState } from 'react';
import { listTeams } from '../api/hackathonApi.js';
import { USE_MOCK_DATA } from '../api/client.js';
import TeamCard from '../components/TeamCard.jsx';
import { useApi } from '../hooks/useApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import './TeamsPage.css';

// All teams as cards, with filters (by track once there are tracks; until then ALL / WANTED). (The home page shows a short departure-board version.)

export default function TeamsPage() {
  const { data: teams, error, loading } = useApi(listTeams, []);
  const [filter, setFilter] = useState('ALL');
  const { tracks } = useEventContent();
  const filters = ['ALL', ...tracks.map((t) => t.toUpperCase()), 'WANTED'];

  const visible = (teams ?? []).filter((team) => {
    if (filter === 'ALL') return true;
    if (filter === 'WANTED') return team.size > team.members.length;
    return team.track === filter;
  });

  return (
    <section className="section teams ink-block" aria-label="Teams">
      <div className="container">
        <div className="section-head">
          <div>
            <div className="eyebrow teams__eyebrow"><b>{teams ? teams.length : error ? '–' : '…'}</b>REGISTERED</div>
            <h1 className="section-title font-display">TEAMS</h1>
          </div>
          <div className="teams__filters font-mono" role="group" aria-label="Filter teams">
            {filters.map((name) => (
              <button key={name} type="button" aria-pressed={filter === name} onClick={() => setFilter(name)}>{name}</button>
            ))}
          </div>
        </div>

        {USE_MOCK_DATA && <p className="teams__status font-mono">Example data</p>}
        {loading && <p className="teams__status font-mono">Loading teams…</p>}
        {error && <p className="teams__status font-mono">Couldn’t load teams.</p>}
        {!loading && !error && visible.length === 0 && <p className="teams__status font-mono">{emptyMessage(teams.length, filter)}</p>}

        <div className="teams__grid">
          {visible.map((team) => (
            <TeamCard key={team.id} team={team} number={teams.indexOf(team) + 1} />
          ))}
        </div>
      </div>
    </section>
  );
}

function emptyMessage(teamCount, filter) {
  if (teamCount === 0) return 'No teams yet.';
  if (filter === 'WANTED') return 'No team has open seats right now.';
  return 'No teams on this track yet.';
}
