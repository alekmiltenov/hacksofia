import { Link } from 'react-router-dom';
import { USE_MOCK_DATA } from '../api/client.js';
import { listTeams } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useInView } from '../hooks/useInView.js';
import './TeamsHall.css';

// TEAMS on the home page: the hall, live. One table per team, as long as the team is big.
// Each seat is a person: filled = confirmed, hollow = still open. A full team's table is solid,
// a team with open seats has an empty one. Hover (or focus) a table to see the team; click to open it.
// Free tables (dashed) fill the floor up to MIN_TABLES so a young hall doesn't look empty.

const MIN_TABLES = 24;
const HIRING_LIMIT = 3;

/** Seats in two rows: half on top (rounded up), the rest below. Confirmed first. */
function seatRows(team) {
  const seats = Array.from({ length: team.size }, (_, i) => i < team.members.length);
  const top = Math.ceil(team.size / 2);
  return [seats.slice(0, top), seats.slice(top)];
}

export default function TeamsHall() {
  const { data: teams, error, loading } = useApi(listTeams, []);
  const [floorRef, inView] = useInView({ threshold: 0.15 });
  const list = teams ?? [];
  const hackers = list.reduce((sum, t) => sum + t.members.length, 0);
  const openSeats = list.reduce((sum, t) => sum + Math.max(0, t.size - t.members.length), 0);
  const hiring = list.filter((t) => t.size > t.members.length);
  const freeTables = Math.max(0, MIN_TABLES - list.length);

  return (
    <section id="teams" className="section hall" aria-labelledby="teams-title">
      <div className="container">
        <div className="section-head hall__head">
          <h2 id="teams-title" className="section-title font-display">TEAMS</h2>
          <dl className="hall__stats">
            <Stat value={list.length} label="TEAMS" />
            <Stat value={hackers} label="HACKERS" />
            <Stat value={openSeats} label="OPEN SEATS" />
          </dl>
        </div>

        <div className="hall__body">
          <div className="hall__main">
            <div ref={floorRef} className={`hall__floor${inView ? ' hall__floor--in' : ''}`}>
              {loading && <p className="hall__message font-mono">LOADING THE HALL…</p>}
              {error && <p className="hall__message font-mono">COULDN’T LOAD TEAMS</p>}
              {list.map((team, i) => <Table key={team.id} team={team} index={i} />)}
              {!loading && !error && Array.from({ length: freeTables }, (_, i) => (
                <span key={`free${i}`} className="hall__free" aria-hidden="true" style={{ '--i': list.length + i }} />
              ))}
            </div>
            <div className="hall__legend font-mono" aria-hidden="true">
              <span><i className="hall__seat hall__seat--in" />CONFIRMED</span>
              <span><i className="hall__seat" />OPEN SEAT</span>
              <span><i className="hall__key hall__key--full" />TEAM FULL</span>
              <span><i className="hall__key" />HAS OPEN SEATS</span>
              <span><i className="hall__key hall__key--free" />FREE TABLE</span>
              {USE_MOCK_DATA && <span className="hall__demo">DEMO DATA</span>}
            </div>
          </div>

          <aside className="hall__side" aria-label="Teams hiring now">
            <p className="hall__side-title font-mono">● HIRING NOW · {hiring.length} {hiring.length === 1 ? 'TEAM' : 'TEAMS'}</p>
            {hiring.length === 0 && !loading && !error && (
              <p className="hall__side-empty">{list.length ? 'Every team is full right now. Start your own.' : 'No teams yet. Start the first one.'}</p>
            )}
            <ul className="hall__hiring">
              {hiring.slice(0, HIRING_LIMIT).map((team) => {
                const open = team.size - team.members.length;
                return (
                  <li key={team.id}>
                    <div>
                      <span className="hall__hiring-name font-display">{team.name.toUpperCase()}</span>
                      <span className="hall__hiring-meta font-mono">
                        {team.members.length}/{team.size} · {team.openRoles.length ? `NEEDS ${team.openRoles.join(' + ').toUpperCase()}` : `${open} SEAT${open > 1 ? 'S' : ''} OPEN`}
                      </span>
                    </div>
                    <Link to={`/teams/${team.id}`} className="hall__ask font-mono">ASK →</Link>
                  </li>
                );
              })}
            </ul>
            <div className="hall__actions font-mono">
              <Link to="/teams" className="button button--accent">ALL {list.length || ''} TEAMS →</Link>
              <Link to="/#register" className="button button--outline">SIGN UP TO JOIN</Link>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Stat({ value, label }) {
  return (
    <div className="hall__stat">
      <dt className="font-mono">{label}</dt>
      <dd className="font-display">{value}</dd>
    </div>
  );
}

function Table({ team, index }) {
  const [top, bottom] = seatRows(team);
  const taken = team.members.length;
  const open = team.size - taken;
  const full = open <= 0;
  const status = full ? `FULL TEAM · ${taken}/${team.size}` : `${taken}/${team.size} · ${open} SEAT${open > 1 ? 'S' : ''} OPEN`;
  const seats = (row, flip) => (
    <span className="hall__seats">
      {row.map((filled, k) => <i key={k} className={`hall__seat${filled ? ' hall__seat--in' : ''}${flip ? ' hall__seat--flip' : ''}`} />)}
    </span>
  );
  return (
    <Link
      to={`/teams/${team.id}`}
      className={`hall__table${full ? ' hall__table--full' : ''}`}
      style={{ '--i': index, '--cols': Math.ceil(team.size / 2) }}
      aria-label={`${team.name}: ${taken} of ${team.size} seats taken${full ? ', team full' : ''}`}
    >
      {seats(top, false)}
      <span className="hall__slab" />
      {seats(bottom, true)}
      <span className="hall__card" aria-hidden="true">
        <b className="font-display">{team.name.toUpperCase()}</b>
        <span className="font-mono">{status}</span>
        <span className="hall__card-go font-mono">VIEW TEAM →</span>
      </span>
    </Link>
  );
}
