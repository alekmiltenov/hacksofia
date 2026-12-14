import { useTranslation } from 'react-i18next';
import Button from '../ui/Button.jsx';
import PageHeader from '../ui/PageHeader.jsx';

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <section className="container section" style={{ minHeight: '50vh' }}>
      <PageHeader title="404" description={t('notFound.message')} />
      <Button to="/">{t('common.backHome')}</Button>
    </section>
  );
}
