import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { listPeopleLookingForTeam } from '../../api/hackathonApi.js';
import { useApi } from '../../hooks/useApi.js';
import Tabs from '../../ui/Tabs.jsx';
import PeopleView from './PeopleView.jsx';
import './TeamViews.css';

// The teams page's two views: the teams grid (children) and the people looking for a team.
// The open one is kept in the URL (?view=people), so it can be linked and survives a reload.
export default function TeamViews({ children }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const [attempt, setAttempt] = useState(0);
  // Loaded here, not in the view: the tab shows the count before it's opened
  const people = useApi(listPeopleLookingForTeam, [attempt]);

  return (
    <Tabs
      className="team-views"
      label={t('people.views')}
      value={params.get('view') ?? 'teams'}
      onChange={(view) => setParams(view === 'people' ? { view } : {}, { replace: true })}
      tabs={[
        { id: 'teams', label: t('people.teamsTab'), content: children },
        {
          id: 'people',
          label: people.data ? t('people.tabCount', { count: people.data.length }) : t('people.tab'),
          content: <PeopleView {...people} onRetry={() => setAttempt(attempt + 1)} />,
        },
      ]}
    />
  );
}
