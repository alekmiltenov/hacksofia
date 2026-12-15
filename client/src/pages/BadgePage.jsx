import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getPerson, listTeams } from '../api/hackathonApi.js';
import { EVENT } from '../config.js';
import { useApi } from '../hooks/useApi.js';
import { usePageTitle } from '../hooks/usePageTitle.js';
import { errorMessage, gradeName, personName, skillName } from '../i18n/format.js';
import { doodleMask } from '../utils/doodle.js';
import { BUST_BOX } from '../utils/figure.js';
import { hashString, initials, seededRandom } from '../utils/seeded.js';
import Avatar from '../components/Avatar.jsx';
import Button from '../ui/Button.jsx';
import Card from '../ui/Card.jsx';
import NotFoundPage from './NotFoundPage.jsx';
import PageMessage from './PageMessage.jsx';
import './BadgePage.css';

// A hacker's profile, styled as a lanyard event badge.
export default function BadgePage() {
  const { t } = useTranslation();
  const { personId } = useParams();
  const navigate = useNavigate();
  const { data, error, loading, reload } = useApi(async () => {
    const person = await getPerson(personId);
    // A public profile doesn't name its team, so find the team that lists this person.
    const team = person.lookingForTeam ? null : (await listTeams()).find((t) => t.members.some((m) => m.id === person.id)) ?? null;
    return { person, team };
  }, [personId]);

  usePageTitle(data ? personName(data.person) : null);

  if (loading) return <PageMessage>{t('badge.loading')}</PageMessage>;
  if (error?.status === 404) return <NotFoundPage />;
  if (error) return <PageMessage title={t('badge.loadFailed')} onRetry={reload}>{errorMessage(error.code)}</PageMessage>;

  const { person, team } = data;
  const name = personName(person);
  const grade = person.grade.startsWith('uni') ? gradeName(person.grade) : person.grade;
  const hasTeamInfo = Boolean(team) || person.lookingForTeam; // an organizer without a team isn't looking for one
  const teammates = team ? team.members.filter((m) => m.id !== person.id) : [];
  const badgeNumber = String((hashString(person.id) % 900) + 100).padStart(4, '0');
  const skillRandom = seededRandom(`${person.id}-skills`);
  const photoMask = doodleMask(person.avatar, BUST_BOX);

  return (
    <section className="badge-page dots">
      <div className="container badge-page__inner">
        <div className="badge-page__left">
          <Button variant="ghost" className="badge-page__back" onClick={() => navigate(-1)}>{t('badge.back')}</Button>
          <div>
            <div className="badge__strap" aria-hidden="true" />
            <article className="badge">
              <header className="badge__head">
                <span className="font-display">{EVENT.name}</span>
                <span className="font-mono">{t('badge.number', { number: badgeNumber })}</span>
              </header>
              <div className="badge__body">
                <div className="badge__identity">
                  <span className={`badge__photo font-display${photoMask ? ' badge__photo--doodle' : ''}`}>
                    {photoMask ? (
                      <>
                        <span className="badge__doodle" aria-hidden="true" style={{ WebkitMaskImage: photoMask, maskImage: photoMask }} />
                        <span className="visually-hidden">{initials(name)}</span>
                      </>
                    ) : initials(name)}
                  </span>
                  <div>
                    <h1 className="badge__name font-display">{name}</h1>
                    {person.role && <span className="badge__role font-mono">{skillName(person.role).toUpperCase()}</span>}
                  </div>
                </div>
                <div className="badge__footer">
                  <dl className="badge__facts font-mono">
                    {hasTeamInfo && <><dt>{t('badge.team')}</dt><dd>{team ? team.name.toUpperCase() : t('badge.noTeam')}</dd></>}
                    {person.school && <><dt>{t('badge.school')}</dt><dd>{person.school.toUpperCase()}</dd></>}
                    {grade && <><dt>{t('badge.grade')}</dt><dd>{grade.toUpperCase()}</dd></>}
                    {person.handle && <><dt>GITHUB</dt><dd>@{person.handle}</dd></>}
                  </dl>
                  <QrPattern seed={person.id} />
                </div>
              </div>
            </article>
          </div>
          {hasTeamInfo && (
            <Button size="l" shadow to={team ? `/teams/${team.id}` : '/teams'}>
              {team ? t('badge.seeTeam', { name: team.name.toUpperCase() }) : t('badge.findTeam')}
            </Button>
          )}
        </div>

        <div className="badge-page__right">
          {(hasTeamInfo || person.bio) && (
            <div>
              {hasTeamInfo && <span className="badge-page__status font-mono">{team ? t('badge.inTeam', { name: team.name.toUpperCase() }) : t('badge.lookingForTeam')}</span>}
              {person.bio && <p className="badge-page__bio">{person.bio}</p>}
            </div>
          )}
          {person.skills.length > 0 && (
            <div>
              <h2 className="label badge-page__label">{t('badge.skills')}</h2>
              <div className="badge-page__skills font-display">
                {person.skills.map((skill) => <span key={skill} style={{ rotate: `${((skillRandom() - 0.5) * 4).toFixed(1)}deg` }}>{skillName(skill).toUpperCase()}</span>)}
              </div>
            </div>
          )}
          {teammates.length > 0 && (
            <div>
              <h2 className="label badge-page__label">{t('badge.teammates')}</h2>
              <div className="badge-page__mates">
                {teammates.map((mate) => (
                  <Card as={Link} key={mate.id} to={`/hackers/${mate.id}`} className="badge-page__mate">
                    <Avatar name={personName(mate)} avatar={mate.avatar} size={48} highlight />
                    <span><b>{personName(mate)}</b><small className="font-mono">{skillName(mate.role)}</small></span>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

// Decorative QR-looking pattern (not a real QR code), the same for the same person.
function QrPattern({ seed }) {
  const random = seededRandom(`${seed}-qr`);
  const isFinder = (x, y) => (x < 3 && y < 3) || (x > 7 && y < 3) || (x < 3 && y > 7);
  const isFinderCentre = (x, y) => (x === 1 || x === 9) && y === 1 || (x === 1 && y === 9);
  const cells = Array.from({ length: 121 }, (_, i) => {
    const x = i % 11;
    const y = Math.floor(i / 11);
    if (isFinder(x, y)) return isFinderCentre(x, y) ? 'var(--white)' : 'var(--black)';
    return random() > 0.5 ? 'var(--black)' : 'transparent';
  });
  return (
    <div className="badge__qr" aria-hidden="true">
      {cells.map((colour, i) => <i key={i} style={{ background: colour }} />)}
    </div>
  );
}
