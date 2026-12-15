import { useTranslation } from 'react-i18next';
import { localized } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import Section from '../../ui/Section.jsx';
import MentorOrJudgeCard from '../mentors/MentorOrJudgeCard.jsx';
import '../MentorsPage.css'; // the mentor card's styles
import './ProjectAndMentor.css';

// What everyone sees of the team's project and mentor, each only when there is something to show (AGENTS.md §8).
// The project's title is already at the top of the page, under the team's name.
export default function ProjectAndMentor({ project, mentor }) {
  const { t } = useTranslation();
  const { description, repoUrl, websiteUrl } = project ?? {}; // the example teams have no project
  const hasLinks = Boolean(repoUrl || websiteUrl);

  return (
    <>
      {(description || hasLinks) && (
        <Section title={t('team.project')} className="team-about">
          {description && <p className="team-about__description">{description}</p>}
          {hasLinks && (
            <div className="team-about__links">
              {repoUrl && <Button variant="outline" size="s" href={repoUrl} target="_blank" rel="noreferrer">{t('team.repo')}</Button>}
              {websiteUrl && <Button variant="outline" size="s" href={websiteUrl} target="_blank" rel="noreferrer">{t('team.website')}</Button>}
            </div>
          )}
        </Section>
      )}
      {mentor && (
        <Section title={t('team.mentor')} className="team-about">
          <MentorOrJudgeCard person={mentor}>
            <p className="team-about__expertise">{localized(mentor, 'expertise')}</p>
          </MentorOrJudgeCard>
        </Section>
      )}
    </>
  );
}
