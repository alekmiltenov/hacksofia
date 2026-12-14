import { useTranslation } from 'react-i18next';
import { judgesApi } from '../../api/adminApi.js';
import { BilingualFields, ImageUrlField, TextField, VisibleField, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';
import NameCell from './NameCell.jsx';

const OPTIONAL = ['company', 'bioBg', 'bioEn', 'photoUrl'];
const MAX_NAME_LENGTH = 100; // server/API.md, admin judges: name and company
const MAX_BIO_LENGTH = 1000;

export default function AdminJudgesPage() {
  const { t } = useTranslation();
  const texts = {
    title: t('admin.judges.title'),
    description: t('admin.judges.description'),
    caption: t('admin.judges.caption'),
    add: t('admin.judges.add'),
    addTitle: t('admin.judges.addTitle'),
    editTitle: t('admin.judges.editTitle'),
    deleteTitle: t('admin.judges.deleteTitle'),
    deleteText: (judge) => t('admin.judges.deleteText', { name: judge.name }),
    empty: t('admin.judges.empty'),
  };
  const columns = [
    {
      key: 'name',
      label: t('admin.content.name'),
      sortable: true,
      render: (judge) => <NameCell name={judge.name} imageUrl={judge.photoUrl} isVisible={judge.isVisible} />,
    },
    { key: 'company', label: t('admin.content.company'), sortable: true, render: (judge) => judge.company ?? '—' },
  ];
  return (
    <AdminResource
      texts={texts}
      load={judgesApi.list}
      columns={columns}
      searchText={(judge) => `${judge.name} ${judge.company ?? ''}`}
      toForm={(judge) => ({ ...textValues(judge, ['name', ...OPTIONAL]), isVisible: judge?.isVisible ?? true })}
      Fields={JudgeFields}
      dialogSize="l"
      save={saveJudge}
      remove={judgesApi.remove}
    />
  );
}

function JudgeFields(form) {
  const { t } = useTranslation();
  return (
    <>
      <TextField {...form} name="name" label={t('admin.content.name')} maxLength={MAX_NAME_LENGTH} required />
      <TextField {...form} name="company" label={t('admin.content.company')} maxLength={MAX_NAME_LENGTH} />
      <BilingualFields {...form} name="bio" label={t('admin.content.bio')} maxLength={MAX_BIO_LENGTH} multiline />
      <ImageUrlField {...form} name="photoUrl" label={t('admin.content.photoUrl')} />
      <VisibleField {...form} />
    </>
  );
}

function saveJudge(values, judge) {
  return judgesApi.save(judge, { name: values.name, ...optionalValues(values, OPTIONAL), isVisible: values.isVisible });
}
