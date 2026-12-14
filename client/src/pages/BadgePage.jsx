import { Link, useNavigate, useParams } from 'react-router-dom';
import { getPerson, listTeams } from '../api/hackathonApi.js';
import { EVENT } from '../config.js';
import { useApi } from '../hooks/useApi.js';
import { hashString, initials, seededRandom } from '../utils/seeded.js';
import Avatar from '../components/Avatar.jsx';
import NotFoundPage from './NotFoundPage.jsx';
import PageMessage from './PageMessage.jsx';
import './BadgePage.css';

// A hacker's profile, styled as a lanyard event badge.
export default function BadgePage() {
  const { personId } = useParams();
  const navigate = useNavigate();
  const { data, error, loading } = useApi(async () => {
    const person = await getPerson(personId);
    // A public profile doesn't name its team, so find the team that lists this person.
    const team = person.lookingForTeam ? null : (await listTeams()).find((t) => t.members.some((m) => m.id === person.id)) ?? null;
    return { person, team };
  }, [personId]);

  if (loading) return <PageMessage>Loading badge…</PageMessage>;
  if (error?.status === 404) return <NotFoundPage />;
  if (error) return <PageMessage title="Couldn’t load the badge">Something went wrong. Please try again in a moment.</PageMessage>;

  const { person, team } = data;
  const teammates = team ? team.members.filter((m) => m.id !== person.id) : [];
  const badgeNumber = String((hashString(person.id) % 900) + 100).padStart(4, '0');
  const skillRandom = seededRandom(`${person.id}-skills`);

  return (
    <section className="badge-page dots">
      <div className="container badge-page__inner">
        <div className="badge-page__left">
          <button type="button" className="badge-page__back font-mono" onClick={() => navigate(-1)}>← BACK</button>
          <div>
            <div className="badge__strap" aria-hidden="true" />
            <article className="badge">
              <header className="badge__head">
                <span className="font-display">{EVENT.name}</span>
                <span className="font-mono">HACKER #{badgeNumber}</span>
              </header>
              <div className="badge__body">
                <div className="badge__identity">
                  <span className="badge__photo font-display">{initials(person.name)}</span>
                  <div>
                    <h1 className="badge__name font-display">{person.name}</h1>
                    {person.role && <span className="badge__role font-mono">{person.role.toUpperCase()}</span>}
                  </div>
                </div>
                <div className="badge__footer">
                  <dl className="badge__facts font-mono">
                    <dt>TEAM</dt><dd>{team ? team.name.toUpperCase() : 'NO TEAM YET'}</dd>
                    {person.school && <><dt>SCHOOL</dt><dd>{person.school.toUpperCase()}</dd></>}
                    {person.grade && <><dt>GRADE</dt><dd>{person.grade.toUpperCase()}</dd></>}
                    {person.handle && <><dt>GITHUB</dt><dd>@{person.handle}</dd></>}
                  </dl>
                  <QrPattern seed={person.id} />
                </div>
              </div>
            </article>
          </div>
          {team
            ? <Link to={`/teams/${team.id}`} className="button button--accent button--shadow badge-page__cta">SEE {team.name.toUpperCase()} →</Link>
            : <Link to="/teams" className="button button--accent button--shadow badge-page__cta">FIND A TEAM →</Link>}
        </div>

        <div className="badge-page__right">
          <div>
            <span className="badge-page__status font-mono">{team ? `IN TEAM · ${team.name.toUpperCase()}` : 'LOOKING FOR A TEAM'}</span>
            {person.bio && <p className="badge-page__bio">{person.bio}</p>}
          </div>
          {person.skills.length > 0 && (
            <div>
              <span className="label">SKILLS</span>
              <div className="badge-page__skills font-display">
                {person.skills.map((skill) => <span key={skill} style={{ rotate: `${((skillRandom() - 0.5) * 4).toFixed(1)}deg` }}>{skill.toUpperCase()}</span>)}
              </div>
            </div>
          )}
          {teammates.length > 0 && (
            <div>
              <span className="label">TEAMMATES</span>
              <div className="badge-page__mates">
                {teammates.map((mate) => (
                  <Link key={mate.id} to={`/hackers/${mate.id}`} className="badge-page__mate">
                    <Avatar name={mate.name} size={48} highlight />
                    <span><b>{mate.name}</b><small className="font-mono">{mate.role}</small></span>
                  </Link>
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
