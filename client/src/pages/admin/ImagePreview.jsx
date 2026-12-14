import { useState } from 'react';
import { useTranslation } from 'react-i18next';

/** A small preview of an image URL, or a note that it doesn't load. */
export default function ImagePreview({ url, alt = '' }) {
  const { t } = useTranslation();
  const [failedUrl, setFailedUrl] = useState(null);
  // The API only takes https, so anything else is a preview of something that can't be saved
  if (failedUrl === url || !url.startsWith('https://')) {
    return <span className="admin__preview-failed">{t('admin.content.previewFailed')}</span>;
  }
  return <img className="admin__preview" src={url} alt={alt} onError={() => setFailedUrl(url)} />;
}
