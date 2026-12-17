import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { listTeams } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useInView } from '../hooks/useInView.js';
import { useSession } from '../hooks/useSession.jsx';
import { formatNumber } from '../i18n/format.js';
import Button from '../ui/Button.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Spinner from '../ui/Spinner.jsx';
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
  const { t } = useTranslation();
  const { signUp } = useEventContent();
  const { user } = useSession();
  const { data: teams, error, loading, reload } = useApi(listTeams, []);
  const [floorRef, inView] = useInView({ threshold: 0.15 });
  const list = teams ?? [];
  const hackers = list.reduce((sum, team) => sum + team.members.length, 0);
  const openSeats = list.reduce((sum, team) => sum + Math.max(0, team.size - team.members.length), 0);
  const hiring = list.filter((team) => team.size > team.members.length);
  const freeTables = Math.max(0, MIN_TABLES - list.length);

  return (
    <section id="teams" data-section="teams" className="section" aria-label={t('hall.title')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={t('hall.title')}
          actions={(
            <dl className="hall__stats">
              <Stat value={list.length} label={t('hall.teams', { count: list.length })} />
              <Stat value={hackers} label={t('hall.hackers', { count: hackers })} />
              <Stat value={openSeats} label={t('hall.openSeats', { count: openSeats })} />
            </dl>
          )}
        />

        <div className="hall__body">
          <div className="hall__main">
            <div ref={floorRef} className={`hall__floor${inView ? ' hall__floor--in' : ''}`}>
              {loading && <p className="hall__message font-mono"><Spinner label={null} size="s" /> {t('hall.loading')}</p>}
              {error && <ErrorState title={t('hall.error')} className="hall__error" onRetry={reload} />}
              {list.map((team, i) => <Table key={team.id} team={team} index={i} />)}
              {!loading && !error && Array.from({ length: freeTables }, (_, i) => (
                <span key={`free${i}`} className="hall__free" aria-hidden="true" style={{ '--i': list.length + i }} />
              ))}
            </div>
            <div className="hall__legend font-mono" aria-hidden="true">
              <span><i className="hall__seat hall__seat--in" />{t('hall.confirmed')}</span>
              <span><i className="hall__seat" />{t('hall.openSeat')}</span>
              <span><i className="hall__key hall__key--full" />{t('hall.full')}</span>
              <span><i className="hall__key" />{t('hall.hasSeats')}</span>
              <span><i className="hall__key hall__key--free" />{t('hall.freeTable')}</span>
            </div>
          </div>

          <aside className="hall__side" aria-label={t('hall.hiringLabel')}>
            <p className="hall__side-title font-mono">{t('hall.hiring', { count: hiring.length })}</p>
            {hiring.length === 0 && !loading && !error && (
              <EmptyState title={t(list.length ? 'hall.allFull' : 'hall.none')} />
            )}
            <ul className="hall__hiring">
              {hiring.slice(0, HIRING_LIMIT).map((team) => {
                const open = team.size - team.members.length;
                return (
                  <li key={team.id}>
                    <div>
                      <span className="hall__hiring-name font-display">{team.name.toUpperCase()}</span>
                      <span className="hall__hiring-meta font-mono">
                        {team.members.length}/{team.size} ·{' '}
                        {team.openRoles.length
                          ? t('hall.needs', { roles: team.openRoles.join(' + ').toUpperCase() })
                          : t('hall.seatsOpen', { count: open })}
                      </span>
                    </div>
                    <Button size="s" to={`/teams/${team.id}`} className="hall__ask">{t('hall.ask')}</Button>
                  </li>
                );
              })}
            </ul>
            <div className="hall__actions">
              <Button to="/teams">{list.length ? t('hall.allTeams', { count: list.length }) : t('hall.browseTeams')}</Button>
              {!user && <Button variant="outline" to="/#register">{signUp.isOpen ? t('hall.signUpToJoin') : t('account.signIn')}</Button>}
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
      <dd className="font-display">{formatNumber(value)}</dd>
    </div>
  );
}

function Table({ team, index }) {
  const { t } = useTranslation();
  const [top, bottom] = seatRows(team);
  const taken = team.members.length;
  const open = team.size - taken;
  const full = open <= 0;
  const status = full ? t('hall.fullStatus', { taken, size: team.size }) : `${taken}/${team.size} · ${t('hall.seatsOpen', { count: open })}`;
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
      aria-label={t(full ? 'hall.seatsTakenFull' : 'hall.seatsTaken', { name: team.name, taken, size: team.size })}
    >
      {seats(top, false)}
      <span className="hall__slab" />
      {seats(bottom, true)}
      <span className="hall__card" aria-hidden="true">
        <b className="font-display">{team.name.toUpperCase()}</b>
        <span className="font-mono">{status}</span>
        <span className="hall__card-go font-mono">{t('hall.view')}</span>
      </span>
    </Link>
  );
}
