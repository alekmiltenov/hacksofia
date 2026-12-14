import { useTranslation } from 'react-i18next';
import Button from '../ui/Button.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import Spinner from '../ui/Spinner.jsx';

// A whole page that is loading, or (with a title) couldn't load.
export default function PageMessage({ title, children }) {
  const { t } = useTranslation();
  return (
    <section className="container section" style={{ minHeight: '50vh' }}>
      {title ? (
        <ErrorState title={title} titleAs="h1" action={<Button to="/">{t('common.backHome')}</Button>}>{children}</ErrorState>
      ) : (
        <p className="font-mono" style={{ color: 'var(--grey-text)' }} role="status"><Spinner label={null} /> {children}</p>
      )}
    </section>
  );
}
