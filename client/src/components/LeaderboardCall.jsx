import { useTranslation } from 'react-i18next';
import { useEventContent } from '../hooks/useEventContent.jsx';
import Button from '../ui/Button.jsx';
import './LeaderboardCall.css';

// Home page: the way to the results, only once organizers have published them.
export default function LeaderboardCall() {
  const { t } = useTranslation();
  const { leaderboardPublished } = useEventContent();
  if (!leaderboardPublished) return null;
  return (
    <section className="container leaderboard-call" aria-labelledby="leaderboard-call-title">
      <h2 id="leaderboard-call-title" className="leaderboard-call__title font-display">{t('leaderboard.homeTitle')}</h2>
      <Button to="/leaderboard" shadow>{t('leaderboard.homeButton')}</Button>
    </section>
  );
}
