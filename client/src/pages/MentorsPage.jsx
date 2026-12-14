import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { USE_MOCK_DATA } from '../api/client.js';
import { getEventSettings, getJudges, getMentors } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { errorMessage, formatDate, localized } from '../i18n/format.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Section from '../ui/Section.jsx';
import Spinner from '../ui/Spinner.jsx';
import MentorOrJudgeCard from './mentors/MentorOrJudgeCard.jsx';
import './MentorsPage.css';

// Browsers fire a longer timer (about 24.8 days) at once
const MAX_TIMER_DELAY = 2 ** 31 - 1;

// Who the mentors and judges are, so teams can choose a mentor before their leader picks one on the team page.

export default function MentorsPage() {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const { data, error, loading } = useApi(loadPeople, [attempt]);

  return (
    <section className="section mentors">
      <div className="container">
        <PageHeader eyebrow={t('mentors.eyebrow')} title={t('mentors.title')} description={t('mentors.description')} />

        {loading && <p className="mentors__status font-mono" role="status"><Spinner label={null} size="s" /> {t('mentors.loading')}</p>}
        {error && (
          <ErrorState title={t('mentors.loadFailed')} onRetry={() => setAttempt(attempt + 1)} retryLabel={t('mentors.retry')}>
            {errorMessage(error.code)}
          </ErrorState>
        )}
        {data && (
          <>
            <Section title={t('mentors.mentorsTitle')}>
              <SelectionStatus opensAt={data.mentorSelectionOpensAt} />
              {data.mentors.length === 0 ? (
                <EmptyState title={t('mentors.noMentors')} />
              ) : (
                <ul className="mentors__grid">
                  {data.mentors.map((mentor) => (
                    <li key={mentor.id}><MentorCard mentor={mentor} /></li>
                  ))}
                </ul>
              )}
            </Section>
            <Section title={t('mentors.judgesTitle')}>
              {data.judges.length === 0 ? (
                <EmptyState title={t('mentors.noJudges')} />
              ) : (
                <ul className="mentors__grid">
                  {data.judges.map((judge) => (
                    <li key={judge.id}><MentorOrJudgeCard person={judge} /></li>
                  ))}
                </ul>
              )}
            </Section>
          </>
        )}
      </div>
    </section>
  );
}

function SelectionStatus({ opensAt }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(Date.now);
  // Switch to the open message when the time arrives while the page is open; a far date waits in steps
  // It compares with the time this render used, so a cutoff that passed before the effect ran still updates the page.
  useEffect(() => {
    if (!opensAt || new Date(opensAt) <= now) return undefined;
    const wait = Math.max(new Date(opensAt) - Date.now(), 0);
    const timer = setTimeout(() => setNow(Date.now()), Math.min(wait, MAX_TIMER_DELAY));
    return () => clearTimeout(timer);
  }, [opensAt, now]);
  // Not set or in the future means nobody can pick yet (AGENTS.md §8)
  const isOpen = opensAt && new Date(opensAt) <= now;
  let message = t('mentors.selectionUnannounced');
  if (isOpen) message = t('mentors.selectionOpen');
  else if (opensAt) message = t('mentors.selectionOpens', { date: formatDate(opensAt, { dateStyle: 'long', timeStyle: 'short' }) });
  return <Alert className="mentors__selection">{message}</Alert>;
}

function MentorCard({ mentor }) {
  const { t } = useTranslation();
  return (
    <MentorOrJudgeCard
      person={mentor}
      badge={
        mentor.freeSpots > 0
          ? <Badge tone="success">{t('mentors.freeSpots', { count: mentor.freeSpots })}</Badge>
          : <Badge tone="outline">{t('mentors.full')}</Badge>
      }
    >
      <dl className="mentors__facts">
        <dt>{t('mentors.expertise')}</dt>
        <dd>{localized(mentor, 'expertise')}</dd>
        {mentor.contact && (
          <>
            <dt>{t('mentors.contact')}</dt>
            <dd>{mentor.contact}</dd>
          </>
        )}
      </dl>
    </MentorOrJudgeCard>
  );
}

// Without a backend there are no mentors or judges, and mentor selection has no date.
async function loadPeople() {
  if (USE_MOCK_DATA) return { mentors: [], judges: [], mentorSelectionOpensAt: null };
  const [mentors, judges, settings] = await Promise.all([getMentors(), getJudges(), getEventSettings()]);
  return { mentors, judges, mentorSelectionOpensAt: settings.mentorSelectionOpensAt };
}
