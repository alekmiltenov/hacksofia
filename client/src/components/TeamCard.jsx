import { useTranslation } from 'react-i18next';
import { localized, personName } from '../i18n/format.js';
import { seededRandom } from '../utils/seeded.js';
import Badge from '../ui/Badge.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import Divider from '../ui/Divider.jsx';
import Avatar from './Avatar.jsx';
import './TeamCard.css';

// Ticket-style card for one team in the grid on the teams page.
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
    <Card as="article" className={`team-card${isFull ? ' team-card--full' : ''}`}>
      <div className="team-card__cover" style={coverStyle}>
        <span className="team-card__number font-display">{String(number).padStart(2, '0')}</span>
        <Badge tone={isFull ? 'light' : 'accent'} stamp className="team-card__stamp">
          {isFull ? t('teamCard.full') : t('teamCard.wanted', { count: openSpots })}
        </Badge>
      </div>
      <Divider dashed className="team-card__perforation" aria-hidden="true" />
      <div className="team-card__body">
        {team.track && <span className="team-card__track font-mono">{t('common.track', { name: localized(team.track, 'name').toUpperCase() })}</span>}
        <h2 className="team-card__name font-display">{team.name}</h2>
        <p className="team-card__pitch">{team.pitch}</p>
        <div className="team-card__footer">
          <div className="team-card__avatars">
            {team.members.map((member) => <Avatar key={member.id} name={personName(member)} avatar={member.avatar} highlight={member.isLeader} />)}
            {Array.from({ length: openSpots }, (_, i) => <Avatar key={`open-${i}`} open />)}
          </div>
          <Button variant="light" to={`/teams/${team.id}`} aria-label={t('teamCard.viewTeam', { name: team.name })}>
            {t('teamCard.view')}
          </Button>
        </div>
      </div>
    </Card>
  );
}
