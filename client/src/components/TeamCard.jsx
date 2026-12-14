import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { localized, personName } from '../i18n/format.js';
import { seededRandom } from '../utils/seeded.js';
import Avatar from './Avatar.jsx';
import './TeamCard.css';

// Ticket-style card for one team in the grid on the home page.
export default function TeamCard({ team, number }) {
  const { t } = useTranslation();
  const random = seededRandom(team.id);
  const openSpots = Math.max(0, team.size - team.members.length);
  const isFull = openSpots === 0;
  const coverStyle = {
    '--dot-size': `${(1.6 + random() * 2.4).toFixed(1)}px`,
    '--fade-angle': `${Math.round(random() * 360)}deg`,
  };

  return (
    <article className={`team-card${isFull ? ' team-card--full' : ''}`}>
      <div className="team-card__cover" style={coverStyle}>
        <span className="team-card__number font-display">{String(number).padStart(2, '0')}</span>
        <span className="team-card__stamp font-mono">{isFull ? t('teamCard.full') : t('teamCard.wanted', { count: openSpots })}</span>
      </div>
      <div className="team-card__perforation" />
      <div className="team-card__body">
        {team.track && <span className="team-card__track font-mono">{t('common.track', { name: localized(team.track, 'name').toUpperCase() })}</span>}
        <h3 className="team-card__name font-display">{team.name}</h3>
        <p className="team-card__pitch">{team.pitch}</p>
        <div className="team-card__footer">
          <div className="team-card__avatars">
            {team.members.map((member) => <Avatar key={member.id} name={personName(member)} highlight={member.isLeader} />)}
            {Array.from({ length: openSpots }, (_, i) => <Avatar key={`open-${i}`} open />)}
          </div>
          <Link to={`/teams/${team.id}`} className="button button--light team-card__view font-mono" aria-label={t('teamCard.viewTeam', { name: team.name })}>
            {t('teamCard.view')}
          </Link>
        </div>
      </div>
    </article>
  );
}
