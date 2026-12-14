import { useTranslation } from 'react-i18next';
import Badge from '../../ui/Badge.jsx';
import ImagePreview from './ImagePreview.jsx';

/** The name column of a content list: its picture, and a mark when it's hidden from the site. */
export default function NameCell({ name, imageUrl, isVisible }) {
  const { t } = useTranslation();
  return (
    <span className="admin__name">
      {imageUrl && <ImagePreview url={imageUrl} />}
      <span>{name}</span>
      {!isVisible && <Badge tone="warning">{t('admin.content.hidden')}</Badge>}
    </span>
  );
}
