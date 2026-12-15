import { useTranslation } from 'react-i18next';
import { mentorsApi } from '../../api/adminApi.js';
import { errorMessage, localized } from '../../i18n/format.js';
import { BilingualFields, ImageUrlField, TextField, VisibleField, numberValue, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';
import NameCell from './NameCell.jsx';

const OPTIONAL = ['company', 'expertiseEn', 'bioBg', 'bioEn', 'contact', 'photoUrl'];
const MAX_NAME_LENGTH = 100; // server/API.md, admin mentors: name and company
const MAX_EXPERTISE_LENGTH = 200;
const MAX_BIO_LENGTH = 1000;
const MAX_CONTACT_LENGTH = 200;

export default function AdminMentorsPage() {
  const { t } = useTranslation();
  const columns = [
    {
      key: 'name',
      label: t('admin.content.name'),
      sortable: true,
      render: (mentor) => <NameCell name={mentor.name} imageUrl={mentor.photoUrl} isVisible={mentor.isVisible} />,
    },
    { key: 'company', label: t('admin.content.company'), sortable: true, render: (mentor) => mentor.company ?? '—' },
    { key: 'expertise', label: t('admin.mentors.expertise'), render: (mentor) => localized(mentor, 'expertise') },
    {
      key: 'teamCount',
      label: t('admin.mentors.teams'),
      sortable: true,
      render: (mentor) => t('admin.mentors.picked', { picked: mentor.teamCount, max: mentor.maxTeams }),
    },
  ];
  return (
    <AdminResource
      section="mentors"
      itemName={(mentor) => mentor.name}
      deleteText={(mentor) => t('admin.mentors.deleteText', { name: mentor.name, count: mentor.teamCount })}
      load={mentorsApi.list}
      columns={columns}
      searchText={(mentor) => `${mentor.name} ${mentor.company ?? ''} ${mentor.expertiseBg} ${mentor.expertiseEn ?? ''}`}
      toForm={toForm}
      Fields={MentorFields}
      dialogSize="l"
      save={saveMentor}
      remove={mentorsApi.remove}
      errorText={(error) => (error.code === 'mentor_full' ? t('admin.mentors.tooFewSpots') : errorMessage(error.code))}
    />
  );
}

function MentorFields(form) {
  const { t } = useTranslation();
  const { teamCount } = form.values;
  return (
    <>
      <TextField {...form} name="name" label={t('admin.content.name')} maxLength={MAX_NAME_LENGTH} required />
      <TextField {...form} name="company" label={t('admin.content.company')} maxLength={MAX_NAME_LENGTH} />
      <BilingualFields {...form} name="expertise" label={t('admin.mentors.expertise')} maxLength={MAX_EXPERTISE_LENGTH} required />
      <BilingualFields {...form} name="bio" label={t('admin.content.bio')} maxLength={MAX_BIO_LENGTH} multiline />
      <TextField
        {...form}
        name="contact"
        label={t('admin.mentors.contact')}
        hint={t('admin.mentors.contactHint')}
        maxLength={MAX_CONTACT_LENGTH}
      />
      <ImageUrlField {...form} name="photoUrl" label={t('admin.content.photoUrl')} />
      <TextField
        {...form}
        name="maxTeams"
        label={t('admin.mentors.maxTeams')}
        hint={teamCount === undefined ? undefined : t('admin.mentors.teamsPicked', { count: teamCount })}
        inputMode="numeric"
        required
      />
      <VisibleField {...form} />
    </>
  );
}

function toForm(mentor) {
  return {
    ...textValues(mentor, ['name', 'expertiseBg', ...OPTIONAL]),
    maxTeams: String(mentor?.maxTeams ?? 1),
    isVisible: mentor?.isVisible ?? true,
    teamCount: mentor?.teamCount, // only shown, never sent
  };
}

function saveMentor(values, mentor) {
  return mentorsApi.save(mentor, {
    name: values.name.trim(),
    expertiseBg: values.expertiseBg.trim(),
    ...optionalValues(values, OPTIONAL),
    maxTeams: numberValue(values.maxTeams),
    isVisible: values.isVisible,
  });
}
