import { useTranslation } from 'react-i18next';
import { skillName } from '../../i18n/format.js';
import Button from '../../ui/Button.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import { SKILLS, TSHIRT_SIZES } from '../account/profile.js';
import { gradeOptions } from '../account/ProfileForm.jsx';

export const ROLES = ['participant', 'admin', 'master_admin'];
export const NO_FILTERS = { isTeamless: false, isIncomplete: false, role: '', grade: '', skill: '', tshirtSize: '' };

/** Whether a GET /admin/users user passes the filters. An empty choice lets everyone through. */
export function matchesFilters(user, filters) {
  return (
    (!filters.isTeamless || user.teamId === null) &&
    (!filters.isIncomplete || !user.isProfileComplete) &&
    (!filters.role || user.role === filters.role) &&
    (!filters.grade || user.grade === filters.grade) &&
    (!filters.skill || user.skills.includes(filters.skill)) &&
    (!filters.tshirtSize || user.tshirtSize === filters.tshirtSize)
  );
}

// The participants list's filters, under its search box.
export default function ParticipantFilters({ filters, onChange }) {
  const { t } = useTranslation();
  const set = (field, value) => onChange({ ...filters, [field]: value });
  const isFiltered = Object.keys(NO_FILTERS).some((field) => filters[field] !== NO_FILTERS[field]);
  const selects = [
    { field: 'role', options: ROLES.map((role) => ({ value: role, label: t(`admin.participants.roles.${role}`) })) },
    { field: 'grade', options: gradeOptions(t) },
    { field: 'skill', options: SKILLS.map((skill) => ({ value: skill, label: skillName(skill) })) },
    { field: 'tshirtSize', options: TSHIRT_SIZES.map((size) => ({ value: size, label: size })) },
  ];

  return (
    <div className="admin-participants__filters">
      <div role="group" aria-label={t('admin.participants.filters.label')} className="admin-participants__chips">
        <Button variant="chip" size="s" aria-pressed={filters.isTeamless} onClick={() => set('isTeamless', !filters.isTeamless)}>
          {t('admin.participants.filters.teamless')}
        </Button>
        <Button variant="chip" size="s" aria-pressed={filters.isIncomplete} onClick={() => set('isIncomplete', !filters.isIncomplete)}>
          {t('admin.participants.filters.incomplete')}
        </Button>
        {isFiltered && (
          <Button variant="ghost" size="s" onClick={() => onChange(NO_FILTERS)}>{t('admin.participants.filters.clear')}</Button>
        )}
      </div>
      <div className="admin-participants__selects">
        {selects.map(({ field, options }) => (
          <Field key={field} label={t(`admin.participants.filters.${field}`)}>
            <Select
              options={[{ value: '', label: t('admin.participants.filters.all') }, ...options]}
              value={filters[field]}
              onChange={(event) => set(field, event.target.value)}
            />
          </Field>
        ))}
      </div>
    </div>
  );
}
