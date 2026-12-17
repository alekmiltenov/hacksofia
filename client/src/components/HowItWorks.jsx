import { useTranslation } from 'react-i18next';
import { getSteps } from '../config.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useInView } from '../hooks/useInView.js';
import { useSession } from '../hooks/useSession.jsx';
import Button from '../ui/Button.jsx';
import PageHeader from '../ui/PageHeader.jsx';
import './HowItWorks.css';

// HOW IT WORKS: five steps from sign-up to pitch. Steps marked `now` in config.js are lit up,
// and when the section scrolls in, the line draws itself from step to step.
export default function HowItWorks() {
  const { t } = useTranslation();
  const [ref, inView] = useInView({ threshold: 0.25 });
  const content = useEventContent();
  const { user } = useSession();
  const steps = getSteps(content, t);
  return (
    <section id="how" data-section="how" className="section" aria-label={t('how.title')}>
      <div className="container">
        <PageHeader
          titleAs="h2"
          title={t('how.title')}
          actions={!user && <Button variant="ghost" size="s" to="/#register">{content.signUp.isOpen ? t('how.cta') : t(content.signUp.isWaiting ? 'signUp.notifyMe' : 'account.signIn')}</Button>}
        />
        <ol ref={ref} className={`how__steps${inView ? ' how__steps--in' : ''}`}>
          {steps.map((step, i) => {
            const next = steps[i + 1];
            return (
              <li key={i} className={`how__step${step.now ? ' how__step--now' : ''}`} style={{ '--i': i }}>
                <div className="how__marker" aria-hidden="true">
                  <span className="how__num font-display">{String(i + 1).padStart(2, '0')}</span>
                  {next && <span className={`how__line${step.now && next.now ? ' how__line--done' : ''}`} />}
                </div>
                <span className="how__when font-mono">{step.when}</span>
                <h3 className="how__title font-display">{step.title}</h3>
                <p className="how__text">
                  {step.text}
                  {step.link && <> <a href={step.link.href}>{step.link.label}</a></>}
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
