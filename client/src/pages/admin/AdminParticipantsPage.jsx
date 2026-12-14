import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { deleteUser, listUsers, updateUser } from '../../api/adminApi.js';
import { errorMessage, personName, skillName } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import { gradeOptions, toFieldErrors, TSHIRT_SIZES } from '../account/profile.js';
import AdminResource from './AdminResource.jsx';
import { toChanges, toParticipantForm, validateChanges } from './participant.js';
import ParticipantFields from './ParticipantFields.jsx';
import ParticipantFilters, { matchesFilters, NO_FILTERS } from './ParticipantFilters.jsx';
import './AdminParticipantsPage.css';

const ROLE_TONES = { participant: 'outline', admin: 'light', master_admin: 'accent' };

// Everyone with an account, private details included (GET /api/admin/users). The list lives only in this page's
// state: nothing is saved in the browser. Accounts are made by signing in, so there's no "new" button.
export default function AdminParticipantsPage() {
  const { t } = useTranslation();
  const [filters, setFilters] = useState(NO_FILTERS);
  const columns = useColumns();
  const texts = {
    title: t('admin.participants.title'),
    description: t('admin.participants.description'),
    caption: t('admin.participants.caption'),
    editTitle: t('admin.participants.editTitle'),
    deleteTitle: t('admin.participants.deleteTitle'),
    deleteText: (user) => t(`admin.participants.deleteText.${user.role}`, { name: personName(user), email: user.email }),
    empty: t('admin.participants.empty'),
    noMatches: t('admin.participants.noMatches'),
  };

  return (
    <AdminResource
      texts={texts}
      load={listUsers}
      columns={columns}
      searchText={(user) => [user.name, user.email, user.phone, user.school, user.github, user.teamName].filter(Boolean).join(' ')}
      filter={(user) => matchesFilters(user, filters)}
      filters={<ParticipantFilters filters={filters} onChange={setFilters} />}
      toForm={toParticipantForm}
      Fields={ParticipantFields}
      // save() runs the profile checks; the browser's own required check would block saving any change to
      // someone whose profile still has empty required fields
      noValidate
      save={saveParticipant}
      remove={(user) => deleteUser(user.id)}
      errorText={(error, user) => explainError(t, error, user)}
    />
  );
}

function useColumns() {
  const { t } = useTranslation();
  const gradeLabels = Object.fromEntries(gradeOptions(t).map((grade) => [grade.value, grade.label]));
  const dash = '—';
  return [
    {
      key: 'name',
      label: t('admin.participants.columns.name'),
      sortable: true,
      render: (user) => <Lines main={personName(user)} sub={user.github && `@${user.github}`} />,
    },
    {
      key: 'email',
      label: t('admin.participants.columns.contact'),
      sortable: true,
      render: (user) => {
        const [local, domain] = user.email.split('@');
        return <Lines main={<span className="admin-participants__email">{local}<wbr />@{domain}</span>} sub={user.phone} />;
      },
    },
    {
      key: 'school',
      label: t('admin.participants.columns.school'),
      sortable: true,
      render: (user) => <Lines main={user.school ?? dash} sub={gradeLabels[user.grade]} />,
    },
    { key: 'skills', label: t('admin.participants.columns.skills'), render: (user) => user.skills.map(skillName).join(', ') || dash },
    {
      key: 'tshirtSize',
      label: t('admin.participants.columns.tshirtSize'),
      sortable: true,
      sortValue: (user) => user.tshirtSize && TSHIRT_SIZES.indexOf(user.tshirtSize),
      render: (user) => (
        <Lines main={user.tshirtSize ?? dash} sub={user.allergies && t('admin.participants.allergiesLine', { allergies: user.allergies })} />
      ),
    },
    {
      key: 'teamName',
      label: t('admin.participants.columns.team'),
      sortable: true,
      render: (user) => user.teamName ?? <span className="admin-participants__muted">{t('admin.participants.noTeam')}</span>,
    },
    {
      key: 'role',
      label: t('admin.participants.columns.role'),
      sortable: true,
      render: (user) => (
        <span className="admin-participants__badges">
          <Badge tone={ROLE_TONES[user.role]}>{t(`admin.participants.roles.${user.role}`)}</Badge>
          <Badge tone={user.isProfileComplete ? 'success' : 'warning'}>
            {t(user.isProfileComplete ? 'admin.participants.complete' : 'admin.participants.incomplete')}
          </Badge>
        </span>
      ),
    },
  ];
}

function Lines({ main, sub }) {
  return (
    <>
      <span className="admin-participants__main">{main}</span>
      {sub && <span className="admin-participants__sub">{sub}</span>}
    </>
  );
}

// Sends only the changes, after the profile form's checks. Errors are thrown the way AdminResource shows them:
// a code for the form's summary and `fields` codes next to the inputs.
async function saveParticipant(values) {
  const changes = toChanges(values);
  const errors = validateChanges(values, changes);
  if (Object.keys(errors).length > 0) throw { code: 'validation_failed', fields: errors };
  if (Object.keys(changes).length === 0) return;
  try {
    await updateUser(values.user.id, changes);
  } catch (caught) {
    throw { code: caught.code, fields: caught.code === 'email_taken' ? { email: 'email_taken' } : toFieldErrors(caught) };
  }
}

// The rules behind a 403 or 409 on someone's account, in words (server/API.md, admin users).
function explainError(t, error, user) {
  if (error.code === 'forbidden') return t(user.role === 'master_admin' ? 'admin.participants.forbiddenMaster' : 'admin.participants.forbidden');
  if (error.code === 'leader_must_transfer') return t('admin.participants.leaderMustTransfer', { name: personName(user), team: user.teamName });
  return errorMessage(error.code);
}
