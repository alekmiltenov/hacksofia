import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { gradeName, personName, skillName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Card from '../../ui/Card.jsx';
import TagList from '../../ui/TagList.jsx';

// The whole card opens the badge (the name's link is stretched over it); the GitHub link sits above that.
export default function PersonCard({ person, isYou }) {
  const { t } = useTranslation();
  const grade = gradeName(person.grade);

  return (
    <Card as="li" className="person-card">
      {isYou && <Badge>{t('people.you')}</Badge>}
      <h2 className="person-card__name">
        <Link to={`/hackers/${person.id}`}>{personName(person)}</Link>
      </h2>
      <p className="person-card__school font-mono">{[person.school, grade].filter(Boolean).join(' · ')}</p>
      <TagList items={person.skills.map(skillName)} label={t('badge.skills')} />
      {person.bio && <p className="person-card__bio">{person.bio}</p>}
      {person.handle && (
        <a className="person-card__github font-mono" href={`https://github.com/${encodeURIComponent(person.handle)}`} target="_blank" rel="noreferrer">
          GitHub: @{person.handle}
        </a>
      )}
    </Card>
  );
}
