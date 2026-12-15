import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { getTeam, requestToJoin } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useTiltEffect } from '../hooks/useTiltEffect.js';
import { errorMessage, localized, personName, skillName } from '../i18n/format.js';
import { doodleMask } from '../utils/doodle.js';
import { FIGURE_PATH } from '../utils/figure.js';
import { seededRandom } from '../utils/seeded.js';
import Alert from '../ui/Alert.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import TagList from '../ui/TagList.jsx';
import NotFoundPage from './NotFoundPage.jsx';
import PageMessage from './PageMessage.jsx';
import TeamTools from './team/TeamTools.jsx';
import './TeamPage.css';

// Team page as a "lineup": members stand against a height-chart wall as halftone silhouettes holding
// name placards (tap one for their badge); open spots are dashed outlines you can request to fill.

// The figure outline as a mask, for the dotted silhouette of members without a doodle.
const FIGURE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160'><path d='${FIGURE_PATH}'/></svg>`,
)}")`;
const CHART_MARKS = [190, 180, 170, 160, 150];

export default function TeamPage() {
  const { t } = useTranslation();
  const { teamId } = useParams();
  const [version, setVersion] = useState(0); // bumped by the team tools to load the team again
  const { data: team, error, loading } = useApi(() => getTeam(teamId), [teamId, version]);
  const [joinState, setJoinState] = useState('idle'); // idle | sending | sent | error
  const [joinError, setJoinError] = useState(null); // the error code, while joinState is 'error'
  const wallRef = useTiltEffect(); // the height chart drifts a little behind the figures

  // Reloading the same team keeps it on screen, so the tools don't lose their place
  if (loading && team?.id !== teamId) return <PageMessage>{t('team.loading')}</PageMessage>;
  if (error?.status === 404) return <NotFoundPage />;
  if (error) return <PageMessage title={t('team.loadFailed')}>{errorMessage(error.code)}</PageMessage>;

  const openSpots = Math.max(0, team.size - team.members.length);
  const spots = team.members.length + openSpots;
  const isFull = openSpots === 0;

  async function join() {
    if (joinState === 'sending' || joinState === 'sent') return;
    setJoinState('sending');
    try {
      await requestToJoin(team.id);
      setJoinState('sent');
    } catch (caught) {
      setJoinError(caught.code);
      setJoinState('error');
    }
  }

  return (
    <section className="team-page">
      <div className="container">
        <div className="team-page__top font-mono">
          <Link to="/teams" className="team-page__back">{t('team.allTeams')}</Link>
          {team.track && <span>{t('common.track', { name: localized(team.track, 'name').toUpperCase() })}</span>}
          <span>{team.members.length}/{spots} · {isFull ? t('team.full') : t('team.open', { count: openSpots })}</span>
        </div>
        <h1 className="team-page__name font-display">{team.name}</h1>
        {team.pitch && <p className="team-page__pitch">{team.pitch}</p>}

        <Card shadow ref={wallRef} className="lineup" style={{ '--spots': spots }}>
          <div className="lineup__chart font-mono" aria-hidden="true">
            {CHART_MARKS.map((cm) => <span key={cm}>{cm}</span>)}
          </div>
          <ol className="lineup__row">
            {team.members.map((member, i) => (
              <Suspect key={member.id} member={member} number={i + 1} />
            ))}
            {Array.from({ length: openSpots }, (_, i) => (
              <OpenSpot key={`open-${i}`} role={team.openRoles[i] ?? t('team.anyRole')} number={team.members.length + i + 1} onJoin={join} joinState={joinState} />
            ))}
          </ol>
        </Card>

        <div className="team-page__bottom">
          {team.stack.length > 0 && (
            <div className="team-page__stack font-mono">
              <b>{t('team.stack')}</b>
              <TagList items={team.stack} label={t('team.stack')} />
            </div>
          )}
          {!isFull && (
            <Button shadow onClick={join} loading={joinState === 'sending'} disabled={joinState === 'sent'}>
              {t(`team.join.${joinState}`)}
            </Button>
          )}
          {joinState === 'error' && <Alert tone="error" className="team-page__error">{errorMessage(joinError)}</Alert>}
        </div>

        <TeamTools team={team} onChange={() => setVersion((v) => v + 1)} />
      </div>
    </section>
  );
}

/** A member: their doodle, or a dotted silhouette (height varies per person) + placard. Links to their badge. */
function Suspect({ member, number }) {
  const { t } = useTranslation();
  const height = 80 + seededRandom(member.id)() * 20; // figure size, % of the tallest
  const name = personName(member);
  const role = skillName(member.role);
  const doodle = doodleMask(member.avatar);
  const mask = doodle ?? FIGURE_MASK;
  return (
    <li className={`lineup__spot${member.isLeader ? ' lineup__spot--leader' : ''}`}>
      <Link to={`/hackers/${member.id}`} className="lineup__link" aria-label={role ? `${name}, ${role}` : name}>
        <span className="lineup__stage">
          <span className={`lineup__figure${doodle ? ' lineup__figure--doodle' : ''}`} aria-hidden="true" style={{ width: `${height}%`, WebkitMaskImage: mask, maskImage: mask }} />
        </span>
        <Placard number={number} title={name.split(' ')[0]} subtitle={member.isLeader ? t('team.leader') : role} />
      </Link>
    </li>
  );
}

/** An open role: dashed outline + "WANTED" placard. Tapping it sends a join request. */
function OpenSpot({ role, number, onJoin, joinState }) {
  const { t } = useTranslation();
  return (
    <li className="lineup__spot lineup__spot--open">
      <button type="button" className="lineup__link" onClick={onJoin} aria-label={t('team.joinAs', { role })}>
        <span className="lineup__stage">
          <svg className="lineup__outline" viewBox="0 0 100 160" aria-hidden="true">
            <path d={FIGURE_PATH} vectorEffect="non-scaling-stroke" />
            <text x="50" y="47" textAnchor="middle" className="font-display">?</text>
          </svg>
        </span>
        <Placard number={number} title={t(joinState === 'sent' ? 'team.spotSent' : 'team.spotWanted')} subtitle={role} />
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
