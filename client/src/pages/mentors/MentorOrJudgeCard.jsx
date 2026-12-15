import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import Avatar from '../../components/Avatar.jsx';
import { fallbackLang, localized } from '../../i18n/format.js';
import Card from '../../ui/Card.jsx';
import './MentorOrJudgeCard.css';

/** A mentor or judge: photo (initials when there's none or it doesn't load), name, company, badge, details and bio. */
export default function MentorOrJudgeCard({ person, badge, children }) {
  const { t } = useTranslation();
  const [failedUrl, setFailedUrl] = useState(null);
  const bio = localized(person, 'bio');
  const hasPhoto = person.photoUrl && failedUrl !== person.photoUrl;
  return (
    <Card as="article" className="mentors__card">
      <div className="mentors__card-head">
        {hasPhoto ? (
          <img
            className="mentors__photo"
            src={person.photoUrl}
            alt={t('mentors.photo', { name: person.name })}
            loading="lazy"
            decoding="async"
            onError={() => setFailedUrl(person.photoUrl)}
          />
        ) : (
          <Avatar name={person.name} size={72} />
        )}
        <div className="mentors__card-title">
          <h3 className="mentors__name">{person.name}</h3>
          {person.company && <p className="mentors__company">{person.company}</p>}
          {badge}
        </div>
      </div>
      {children}
      {bio && <p className="mentors__bio" lang={fallbackLang(person, 'bio')}>{bio}</p>}
    </Card>
  );
}
