import { lazy, Suspense } from 'react';
import { useTranslation } from 'react-i18next';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { formatDate } from '../i18n/format.js';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Spinner from '../ui/Spinner.jsx';
import './LegalPage.css';

// Each text is its own chunk, downloaded only when the page is opened.
const TEXTS = {
  privacy: { bg: lazyText(() => import('./legal/PrivacyBg.jsx')), en: lazyText(() => import('./legal/PrivacyEn.jsx')) },
  rules: { bg: lazyText(() => import('./legal/RulesBg.jsx')), en: lazyText(() => import('./legal/RulesEn.jsx')) },
};

// The privacy policy (kind "privacy") and the event rules (kind "rules").
export default function LegalPage({ kind }) {
  const { t, i18n } = useTranslation();
  const { termsVersion } = useEventContent();
  const Text = TEXTS[kind][i18n.language === 'bg' ? 'bg' : 'en'];
  return (
    <section className="container section">
      <PageHeader title={t(`legal.${kind}Title`)} description={termsVersion && t('legal.version', { date: formatDate(termsVersion) })} />
      <div className="legal-text">
        <Suspense fallback={<Spinner label={t('common.loading')} />}>
          <Text />
        </Suspense>
      </div>
    </section>
  );
}

// A deploy deletes the old build's files, so a tab from before it can't load a text. A reload gets the new build.
function lazyText(load) {
  return lazy(() => load().catch(() => ({ default: LoadError })));
}

function LoadError() {
  const { t } = useTranslation();
  return (
    <ErrorState title={t('legal.loadFailedTitle')} onRetry={() => window.location.reload()}>
      {t('legal.loadFailedText')}
    </ErrorState>
  );
}
