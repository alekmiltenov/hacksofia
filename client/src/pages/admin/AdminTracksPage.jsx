import { useTranslation } from 'react-i18next';
import { tracksApi } from '../../api/adminApi.js';
import { TextField, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';

const NAMES = ['nameBg', 'nameEn'];
const MAX_NAME_LENGTH = 60; // server/API.md, admin tracks

export default function AdminTracksPage() {
  const { t } = useTranslation();
  const columns = [
    { key: 'nameBg', label: t('admin.tracks.nameBg'), sortable: true },
    { key: 'nameEn', label: t('admin.tracks.nameEn'), sortable: true, render: (track) => track.nameEn ?? '-' },
  ];
  return (
    <AdminResource
      section="tracks"
      itemName={(track) => track.nameBg}
      deleteText={(track) => t('admin.tracks.deleteText', { name: track.nameBg })}
      load={tracksApi.list}
      columns={columns}
      searchText={(track) => `${track.nameBg} ${track.nameEn ?? ''}`}
      toForm={(track) => textValues(track, NAMES)}
      Fields={TrackFields}
      save={(values, track) => tracksApi.save(track, { nameBg: values.nameBg.trim(), ...optionalValues(values, ['nameEn']) })}
      remove={tracksApi.remove}
    />
  );
}

function TrackFields(form) {
  const { t } = useTranslation();
  return (
    <>
      <TextField {...form} name="nameBg" label={t('admin.tracks.nameBg')} maxLength={MAX_NAME_LENGTH} required />
      <TextField {...form} name="nameEn" label={t('admin.tracks.nameEn')} hint={t('admin.tracks.nameEnHint')} maxLength={MAX_NAME_LENGTH} />
    </>
  );
}
