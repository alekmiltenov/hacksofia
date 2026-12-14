import { useTranslation } from 'react-i18next';
import { createTrack, deleteTrack, listTracks, updateTrack } from '../../api/adminApi.js';
import Field from '../../ui/Field.jsx';
import TextInput from '../../ui/TextInput.jsx';
import AdminResource from './AdminResource.jsx';

const MAX_NAME_LENGTH = 60; // server/API.md, admin tracks

export default function AdminTracksPage() {
  const { t } = useTranslation();
  const texts = {
    title: t('admin.tracks.title'),
    description: t('admin.tracks.description'),
    caption: t('admin.tracks.caption'),
    add: t('admin.tracks.add'),
    addTitle: t('admin.tracks.addTitle'),
    editTitle: t('admin.tracks.editTitle'),
    deleteTitle: t('admin.tracks.deleteTitle'),
    deleteText: (track) => t('admin.tracks.deleteText', { name: track.nameBg }),
    empty: t('admin.tracks.empty'),
  };
  const columns = [
    { key: 'nameBg', label: t('admin.tracks.nameBg'), sortable: true },
    { key: 'nameEn', label: t('admin.tracks.nameEn'), sortable: true, render: (track) => track.nameEn ?? '—' },
  ];
  return (
    <AdminResource
      texts={texts}
      load={listTracks}
      columns={columns}
      searchText={(track) => `${track.nameBg} ${track.nameEn ?? ''}`}
      toForm={(track) => ({ nameBg: track?.nameBg ?? '', nameEn: track?.nameEn ?? '' })}
      Fields={TrackFields}
      save={saveTrack}
      remove={(track) => deleteTrack(track.id)}
    />
  );
}

function TrackFields({ values, errors, onChange }) {
  const { t } = useTranslation();
  return (
    <>
      <Field label={t('admin.tracks.nameBg')} required error={errors.nameBg}>
        <TextInput value={values.nameBg} maxLength={MAX_NAME_LENGTH} onChange={(event) => onChange('nameBg', event.target.value)} />
      </Field>
      <Field label={t('admin.tracks.nameEn')} hint={t('admin.tracks.nameEnHint')} error={errors.nameEn}>
        <TextInput value={values.nameEn} maxLength={MAX_NAME_LENGTH} onChange={(event) => onChange('nameEn', event.target.value)} />
      </Field>
    </>
  );
}

function saveTrack(values, track) {
  // An empty English name means "no translation", which the API takes as null
  const body = { nameBg: values.nameBg, nameEn: values.nameEn.trim() || null };
  return track ? updateTrack(track.id, body) : createTrack(body);
}
