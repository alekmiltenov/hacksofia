import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useParams } from 'react-router-dom';
import { getTeam } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useJoinRequest } from '../hooks/useJoinRequest.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { useSession } from '../hooks/useSession.jsx';
import { useTiltEffect } from '../hooks/useTiltEffect.js';
import { errorMessage, localized, personName, skillName } from '../i18n/format.js';
import { doodleMask } from '../utils/doodle.js';
import { FIGURE_PATH } from '../utils/figure.js';
import { seededRandom } from '../utils/seeded.js';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import TagList from '../ui/TagList.jsx';
import PageMessage from './PageMessage.jsx';
import JoinRequestPanel from './team/JoinRequestPanel.jsx';
import ProjectAndMentor from './team/ProjectAndMentor.jsx';
import TeamTools from './team/TeamTools.jsx';
import './TeamPage.css';

// Team page as a "lineup": members stand against a height-chart wall as halftone silhouettes holding
// name placards (tap one for their badge); open spots are dashed outlines you can request to fill.

// The figure outline as a mask, for the dotted silhouette of members without a doodle.
const FIGURE_MASK = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 160'><path d='${FIGURE_PATH}'/></svg>`,
)}")`;
const CHART_MARKS = [190, 180, 170, 160, 150];

// Keyed by team: a request to one team that's still running, and its error, must not reach the next team's page.
export default function TeamPage() {
  const { teamId } = useParams();
  return <Lineup key={teamId} teamId={teamId} />;
}

function Lineup({ teamId }) {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useApi(() => getTeam(teamId), [teamId]);
  const { team: myTeam, isLoading: isSessionLoading, error: sessionError, refresh } = useSession();
  // The session has a member's own team too: when loading it fails, the team tools stay, with what was typed in them
  const team = data ?? (myTeam?.id === teamId ? myTeam : null);
  const join = useJoinRequest(teamId);
  usePageTitle(team?.name);
  const wallRef = useTiltEffect(); // the height chart drifts a little behind the figures

  // The session says this person joined or left this team, or somebody else did, or it has a new leader (who comes
  // first): load it again
  const memberIds = myTeam?.id === teamId ? myTeam.members.map((member) => member.id).join() : null;
  const knownMemberIds = useRef(undefined); // undefined until the session has loaded
  useEffect(() => {
    if (isSessionLoading) return;
    if (knownMemberIds.current !== undefined && knownMemberIds.current !== memberIds) reload();
    knownMemberIds.current = memberIds;
  }, [isSessionLoading, memberIds, reload]);

  // A request answered not_found: the team was deleted after this page opened. Load it again to show that.
  useEffect(() => {
    if (join.error?.code === 'not_found') reload();
  }, [join.error, reload]);

  if (loading && !team) return <PageMessage>{t('team.loading')}</PageMessage>;
  if (error?.status === 404) {
    // Also where a team deleted after this page opened ends up (see above): the way on is another team
    return (
      <section className="container section" style={{ minHeight: '50vh' }}>
        <ErrorState titleAs="h1" title={t('team.notFound')} action={<Button to="/teams">{t('team.join.allTeams')}</Button>}>
          {t('team.notFoundText')}
        </ErrorState>
      </section>
    );
  }
  if (!team) {
    // Without the session too, a member would see their own team as a visitor does
    const loadAgain = () => {
      reload();
      if (sessionError) refresh();
    };
    return <PageMessage title={t('team.loadFailed')} onRetry={loadAgain}>{errorMessage(error.code)}</PageMessage>;
  }

  const openSpots = Math.max(0, team.size - team.members.length);
  const spots = team.members.length + openSpots;
  const isFull = openSpots === 0;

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
              <OpenSpot key={`open-${i}`} role={team.openRoles[i] ?? t('team.anyRole')} number={team.members.length + i + 1} onJoin={myTeam ? null : join.send} isPending={Boolean(join.pending)} />
            ))}
          </ol>
        </Card>

        {/* A placard is too narrow for a long role, so here they are in full */}
        {!isFull && team.openRoles.length > 0 && (
          <div className="team-page__roles team-page__stack font-mono">
            <b>{t('team.openRoles')}</b>
            <TagList items={team.openRoles} label={t('team.openRoles')} />
          </div>
        )}
        <div className="team-page__bottom">
          {team.stack.length > 0 && (
            <div className="team-page__stack font-mono">
              <b>{t('team.stack')}</b>
              <TagList items={team.stack} label={t('team.stack')} />
            </div>
          )}
          <JoinRequestPanel join={join} isFull={isFull} />
        </div>

        {/* Members have both in the team tools */}
        {myTeam?.id !== team.id && <ProjectAndMentor project={team.project} mentor={team.mentor} />}
        <TeamTools team={team} onChange={reload} />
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

/** An open role: dashed outline + "WANTED" placard. Tapping it sends a join request; without onJoin it's only shown. */
function OpenSpot({ role, number, onJoin, isPending }) {
  const { t } = useTranslation();
  const spot = (
    <>
      <span className="lineup__stage">
        <svg className="lineup__outline" viewBox="0 0 100 160" aria-hidden="true">
          <path d={FIGURE_PATH} vectorEffect="non-scaling-stroke" />
          <text x="50" y="47" textAnchor="middle" className="font-display">?</text>
        </svg>
      </span>
      <Placard number={number} title={t(isPending ? 'team.spotSent' : 'team.spotWanted')} subtitle={role} />
    </>
  );
  return (
    <li className="lineup__spot lineup__spot--open">
      {onJoin ? (
        <button
          type="button"
          className="lineup__link"
          onClick={onJoin}
          aria-disabled={isPending || undefined}
          aria-label={t(isPending ? 'team.join.pendingAs' : 'team.joinAs', { role })}
        >
          {spot}
        </button>
      ) : (
        <div className="lineup__still">{spot}</div>
      )}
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
