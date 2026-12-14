import { useTranslation } from 'react-i18next';
import { mentorsApi } from '../../api/adminApi.js';
import { errorMessage, localized } from '../../i18n/format.js';
import { BilingualFields, ImageUrlField, TextField, VisibleField, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';
import NameCell from './NameCell.jsx';

const OPTIONAL = ['company', 'expertiseEn', 'bioBg', 'bioEn', 'contact', 'photoUrl'];

export default function AdminMentorsPage() {
  const { t } = useTranslation();
  const texts = {
    title: t('admin.mentors.title'),
    description: t('admin.mentors.description'),
    caption: t('admin.mentors.caption'),
    add: t('admin.mentors.add'),
    addTitle: t('admin.mentors.addTitle'),
    editTitle: t('admin.mentors.editTitle'),
    deleteTitle: t('admin.mentors.deleteTitle'),
    deleteText: (mentor) => t('admin.mentors.deleteText', { name: mentor.name, count: mentor.teamCount }),
    empty: t('admin.mentors.empty'),
  };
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
      texts={texts}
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
      <TextField {...form} name="name" label={t('admin.content.name')} required />
      <TextField {...form} name="company" label={t('admin.content.company')} />
      <BilingualFields {...form} name="expertise" label={t('admin.mentors.expertise')} required />
      <BilingualFields {...form} name="bio" label={t('admin.content.bio')} multiline />
      <TextField {...form} name="contact" label={t('admin.mentors.contact')} hint={t('admin.mentors.contactHint')} />
      <ImageUrlField {...form} name="photoUrl" label={t('admin.content.photoUrl')} />
      <TextField
        {...form}
        name="maxTeams"
        label={t('admin.mentors.maxTeams')}
        hint={teamCount === undefined ? undefined : t('admin.mentors.teamsPicked', { count: teamCount })}
        type="number"
        min="1"
        step="1"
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
    name: values.name,
    expertiseBg: values.expertiseBg,
    ...optionalValues(values, OPTIONAL),
    maxTeams: Number(values.maxTeams),
    isVisible: values.isVisible,
  });
}
