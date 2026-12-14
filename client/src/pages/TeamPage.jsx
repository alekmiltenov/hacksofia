import { useState } from 'react';
import { HAS_TRACKS } from '../config.js';
import { Link, useParams } from 'react-router-dom';
import { getTeam, requestToJoin } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useTiltEffect } from '../hooks/useTiltEffect.js';
import { seededRandom } from '../utils/seeded.js';
import NotFoundPage from './NotFoundPage.jsx';
import PageMessage from './PageMessage.jsx';
import './TeamPage.css';

// Team page as a "lineup": members stand against a height-chart wall as halftone silhouettes holding
// name placards (tap one for their badge); open spots are dashed outlines you can request to fill.

// Head-and-shoulders outline in a 100 x 160 box, used for the dotted figures (as a mask) and the dashed open spots.
const FIGURE_PATH = 'M50 15a21 21 0 1 1 0 42a21 21 0 1 1 0-42Z M4 160C4 100 22 64 50 64s46 36 46 96Z';
const FIGURE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160'><path d='${FIGURE_PATH}'/></svg>`,
)}")`;
const CHART_MARKS = [190, 180, 170, 160, 150];

export default function TeamPage() {
  const { teamId } = useParams();
  const { data: team, error, loading } = useApi(() => getTeam(teamId), [teamId]);
  const [joinState, setJoinState] = useState('idle'); // idle | sending | sent | error
  const wallRef = useTiltEffect(); // the height chart drifts a little behind the figures

  if (loading) return <PageMessage>Loading team…</PageMessage>;
  if (error?.status === 404) return <NotFoundPage />;
  if (error) return <PageMessage title="Couldn’t load the team">Something went wrong. Please try again in a moment.</PageMessage>;

  const openSpots = Math.max(0, team.size - team.members.length);
  const spots = team.members.length + openSpots;
  const isFull = openSpots === 0;

  async function join() {
    if (joinState === 'sending' || joinState === 'sent') return;
    setJoinState('sending');
    try {
      await requestToJoin(team.id);
      setJoinState('sent');
    } catch {
      setJoinState('error');
    }
  }
  const joinLabel = { idle: 'REQUEST TO JOIN →', sending: 'SENDING…', sent: 'REQUEST SENT ✓', error: 'TRY AGAIN' }[joinState];

  return (
    <section className="team-page">
      <div className="container">
        <div className="team-page__top font-mono">
          <Link to="/teams" className="team-page__back">← ALL TEAMS</Link>
          {HAS_TRACKS && team.track && <span>TRACK · {team.track.toUpperCase()}</span>}
          <span>{team.members.length}/{spots} {isFull ? '· FULL' : `· ${openSpots} OPEN`}</span>
        </div>
        <h1 className="team-page__name font-display">{team.name}</h1>
        {team.pitch && <p className="team-page__pitch">{team.pitch}</p>}

        <div ref={wallRef} className="lineup" style={{ '--spots': spots }}>
          <div className="lineup__chart font-mono" aria-hidden="true">
            {CHART_MARKS.map((cm) => <span key={cm}>{cm}</span>)}
          </div>
          <ol className="lineup__row">
            {team.members.map((member, i) => (
              <Suspect key={member.id} member={member} number={i + 1} />
            ))}
            {Array.from({ length: openSpots }, (_, i) => (
              <OpenSpot key={`open-${i}`} role={team.openRoles[i] ?? 'ANY ROLE'} number={team.members.length + i + 1} onJoin={join} joinState={joinState} />
            ))}
          </ol>
        </div>

        <div className="team-page__bottom">
          {team.stack.length > 0 && (
            <p className="team-page__stack font-mono"><b>STACK</b> {team.stack.join(' / ').toUpperCase()}</p>
          )}
          {!isFull && (
            <button type="button" className="button button--accent button--shadow" onClick={join} disabled={joinState === 'sending' || joinState === 'sent'}>
              {joinLabel}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}

/** A member: dotted silhouette (height varies per person) + placard. Links to their badge. */
function Suspect({ member, number }) {
  const height = 80 + seededRandom(member.id)() * 20; // figure size, % of the tallest
  return (
    <li className={`lineup__spot${member.isLeader ? ' lineup__spot--leader' : ''}`}>
      <Link to={`/hackers/${member.id}`} className="lineup__link" aria-label={`${member.name}, ${member.role}`}>
        <span className="lineup__stage">
          <span className="lineup__figure" style={{ width: `${height}%`, WebkitMaskImage: FIGURE_MASK, maskImage: FIGURE_MASK }} />
        </span>
        <Placard number={number} title={member.name.split(' ')[0]} subtitle={member.isLeader ? 'LEADER' : member.role} />
      </Link>
    </li>
  );
}

/** An open role: dashed outline + "WANTED" placard. Tapping it sends a join request. */
function OpenSpot({ role, number, onJoin, joinState }) {
  return (
    <li className="lineup__spot lineup__spot--open">
      <button type="button" className="lineup__link" onClick={onJoin} aria-label={`Request to join as ${role}`}>
        <span className="lineup__stage">
          <svg className="lineup__outline" viewBox="0 0 100 160" aria-hidden="true">
            <path d={FIGURE_PATH} vectorEffect="non-scaling-stroke" />
            <text x="50" y="47" textAnchor="middle" className="font-display">?</text>
          </svg>
        </span>
        <Placard number={number} title={joinState === 'sent' ? 'SENT ✓' : 'WANTED'} subtitle={role} />
      </button>
    </li>
  );
}

function Placard({ number, title, subtitle }) {
  return (
    <span className="lineup__placard font-mono">
      <small>#{String(number).padStart(2, '0')}</small>
      <b className="font-display">{title}</b>
      <span>{subtitle}</span>
    </span>
  );
}
