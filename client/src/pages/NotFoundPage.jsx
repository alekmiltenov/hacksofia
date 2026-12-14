import { useTranslation } from 'react-i18next';
import PageMessage from './PageMessage.jsx';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return <PageMessage title="404">{t('notFound.message')}</PageMessage>;
}
