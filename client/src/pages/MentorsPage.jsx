import { useTranslation } from 'react-i18next';
import { getEventSettings, getJudges, getMentors } from '../api/hackathonApi.js';
import { useApi } from '../hooks/useApi.js';
import { useHasOpened } from '../hooks/useHasOpened.js';
import { errorMessage, fallbackLang, formatDate, localized } from '../i18n/format.js';
import Alert from '../ui/Alert.jsx';
import Badge from '../ui/Badge.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import ErrorState from '../ui/ErrorState.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import Section from '../ui/Section.jsx';
import Spinner from '../ui/Spinner.jsx';
import MentorOrJudgeCard from './mentors/MentorOrJudgeCard.jsx';
import './MentorsPage.css';

// Who the mentors and judges are, so teams can choose a mentor before their leader picks one on the team page.

export default function MentorsPage() {
  const { t } = useTranslation();
  const { data, error, loading, reload } = useApi(loadPeople, []);

  return (
    <section className="section mentors">
      <div className="container">
        <PageHeader eyebrow={t('mentors.eyebrow')} title={t('mentors.title')} description={t('mentors.description')} />

        {loading && <p className="mentors__status font-mono" role="status"><Spinner label={null} size="s" /> {t('mentors.loading')}</p>}
        {error && (
          <ErrorState title={t('mentors.loadFailed')} onRetry={reload}>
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
  const isOpen = useHasOpened(opensAt);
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
        <dd lang={fallbackLang(mentor, 'expertise')}>{localized(mentor, 'expertise')}</dd>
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

async function loadPeople() {
  const [mentors, judges, settings] = await Promise.all([getMentors(), getJudges(), getEventSettings()]);
  return { mentors, judges, mentorSelectionOpensAt: settings.mentorSelectionOpensAt };
}
