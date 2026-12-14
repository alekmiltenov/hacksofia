import { Link } from 'react-router-dom';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { seededRandom } from '../utils/seeded.js';
import Avatar from './Avatar.jsx';
import './TeamCard.css';

// Ticket-style card for one team in the grid on the home page.
export default function TeamCard({ team, number }) {
  const hasTracks = useEventContent().tracks.length > 0;
  const random = seededRandom(team.id);
  const isFull = team.openRoles.length === 0;
  const coverStyle = {
    '--dot-size': `${(1.6 + random() * 2.4).toFixed(1)}px`,
    '--fade-angle': `${Math.round(random() * 360)}deg`,
  };

  return (
    <article className={`team-card${isFull ? ' team-card--full' : ''}`}>
      <div className="team-card__cover" style={coverStyle}>
        <span className="team-card__number font-display">{String(number).padStart(2, '0')}</span>
        <span className="team-card__stamp font-mono">{isFull ? 'FULL' : `WANTED · ${team.openRoles.length}`}</span>
      </div>
      <div className="team-card__perforation" />
      <div className="team-card__body">
        {hasTracks && team.track && <span className="team-card__track font-mono">TRACK · {team.track}</span>}
        <h3 className="team-card__name font-display">{team.name}</h3>
        <p className="team-card__pitch">{team.pitch}</p>
        <div className="team-card__footer">
          <div className="team-card__avatars">
            {team.members.map((member, i) => <Avatar key={member.id} name={member.name} highlight={i === 0} />)}
            {team.openRoles.map((role, i) => <Avatar key={`open-${i}`} open />)}
          </div>
          <Link to={`/teams/${team.id}`} className="button button--light team-card__view font-mono" aria-label={`View team ${team.name}`}>
            VIEW →
          </Link>
        </div>
      </div>
    </article>
  );
}
