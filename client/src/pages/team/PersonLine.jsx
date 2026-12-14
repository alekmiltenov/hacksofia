import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { personName, skillName } from '../../i18n/format.js';

// One person in a team tools list: their name (to their badge), school and skills, and the actions as children,
// grouped under the person's name so screen readers say whom ACCEPT or CANCEL is for.
export default function PersonLine({ person, children }) {
  useTranslation(); // re-render the skills when the language changes
  const details = [person.school, ...person.skills.map(skillName)].filter(Boolean).join(' · ');
  return (
    <li className="team-tools__person">
      <span className="team-tools__who">
        <Link to={`/hackers/${person.id}`}>{personName(person)}</Link>
        {details && <small>{details}</small>}
      </span>
      <span className="team-tools__actions" role="group" aria-label={personName(person)}>{children}</span>
    </li>
  );
}
