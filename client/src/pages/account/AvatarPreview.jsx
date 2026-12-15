import { useTranslation } from 'react-i18next';
import Doodle from '../../components/Doodle.jsx';
import { personName } from '../../i18n/format.js';

// How the drawing looks where it's shown: the team page's lineup (as a member and as the leader) and the small
// round avatar, at its usual 38px and a bigger size.
export default function AvatarPreview({ cells, user }) {
  const { t } = useTranslation();
  const name = personName(user).split(' ')[0];
  return (
    <figure className="avatar-preview">
      <figcaption className="avatar-preview__title">{t('account.avatar.preview.title')}</figcaption>
      <div className="avatar-preview__items">
        <div className="avatar-preview__item">
          <Doodle cells={cells} className="avatar-preview__figure" />
          <span className="avatar-preview__placard">{name}</span>
          <span className="avatar-preview__label">{t('account.avatar.preview.member')}</span>
        </div>
        <div className="avatar-preview__item">
          <Doodle cells={cells} className="avatar-preview__figure avatar-preview__figure--leader" />
          <span className="avatar-preview__placard avatar-preview__placard--leader">{name}</span>
          <span className="avatar-preview__label">{t('account.avatar.preview.leader')}</span>
        </div>
        <div className="avatar-preview__item">
          <span className="avatar-preview__rounds">
            <span className="avatar-preview__round" style={{ width: 64, height: 64 }}><Doodle cells={cells} head /></span>
            <span className="avatar-preview__round" style={{ width: 38, height: 38 }}><Doodle cells={cells} head /></span>
          </span>
          <span className="avatar-preview__label">{t('account.avatar.preview.round')}</span>
        </div>
      </div>
    </figure>
  );
}
