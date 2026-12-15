import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { getLeaderboard } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { errorMessage, fallbackLang, localized } from '../i18n/format.js';
import Card from '../ui/Card.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import PageMessage from './PageMessage.jsx';
import './LeaderboardPage.css';

// The results organizers entered, in their order. Until they publish them: "coming soon".
export default function LeaderboardPage() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useApi(getLeaderboard, []);

  if (loading) return <PageMessage>{t('leaderboard.loading')}</PageMessage>;
  if (error) return <PageMessage title={t('leaderboard.loadFailed')} onRetry={reload}>{errorMessage(error.code)}</PageMessage>;

  return (
    <section className="section leaderboard">
      <div className="container">
        <PageHeader eyebrow={t('leaderboard.eyebrow')} title={t('leaderboard.title')} />
        {data.results.length === 0 ? (
          data.published ? (
            <EmptyState title={t('leaderboard.none')} />
          ) : (
            <EmptyState title={t('leaderboard.soon')}>{t('leaderboard.soonText')}</EmptyState>
          )
        ) : (
          <ol className="leaderboard__list">
            {data.results.map((result) => <Entry key={result.id} result={result} />)}
          </ol>
        )}
      </div>
    </section>
  );
}

// An entry without a place is an award on its own: a star stands where the number would.
function Entry({ result }) {
  const { t } = useTranslation();
  const award = localized(result, 'award');
  return (
    <li>
      <Card shadow={result.place === 1} className="leaderboard__entry">
        {result.place ? (
          <p className="leaderboard__place font-display">
            <span className="visually-hidden">{t('leaderboard.place')} </span>
            {result.place}
          </p>
        ) : (
          <p className="leaderboard__place font-display" aria-hidden="true">★</p>
        )}
        <div>
          {award && <p className="leaderboard__award font-mono" lang={fallbackLang(result, 'award')}>{award}</p>}
          <h2 className="leaderboard__team font-display">
            <Link to={`/teams/${result.teamId}`}>{result.teamName}</Link>
          </h2>
          {result.projectTitle && <p className="leaderboard__project">{result.projectTitle}</p>}
          {result.note && <p className="leaderboard__note font-mono">{result.note}</p>}
        </div>
      </Card>
    </li>
  );
}
