import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Avatar from '../../components/Avatar.jsx';
import { localized } from '../../i18n/format.js';
import Card from '../../ui/Card.jsx';

/** A mentor or judge: photo (initials when there's none or it doesn't load), name, company, badge, details and bio. */
export default function PersonCard({ person, badge, children }) {
  const { t } = useTranslation();
  const [failedUrl, setFailedUrl] = useState(null);
  const bio = localized(person, 'bio');
  const hasPhoto = person.photoUrl && failedUrl !== person.photoUrl;
  return (
    <Card as="article" className="person-card">
      <div className="person-card__head">
        {hasPhoto ? (
          <img
            className="person-card__photo"
            src={person.photoUrl}
            alt={t('mentors.photo', { name: person.name })}
            onError={() => setFailedUrl(person.photoUrl)}
          />
        ) : (
          <Avatar name={person.name} size={72} />
        )}
        <div className="person-card__title">
          <h3 className="person-card__name">{person.name}</h3>
          {person.company && <p className="person-card__company">{person.company}</p>}
          {badge}
        </div>
      </div>
      {children}
      {bio && <p className="person-card__bio">{bio}</p>}
    </Card>
  );
}
