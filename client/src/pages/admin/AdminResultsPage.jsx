import { createContext, useCallback, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { createResult, deleteResult, listResults, listTeams, updateResult } from '../../api/adminApi.js';
import { localized } from '../../i18n/format.js';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import TextArea from '../../ui/TextArea.jsx';
import TextInput from '../../ui/TextInput.jsx';
import AdminResource from './AdminResource.jsx';
import ResultsPublishing from './ResultsPublishing.jsx';

// server/API.md, admin results
const MAX_AWARD_LENGTH = 100;
const MAX_NOTE_LENGTH = 300;

const TeamsContext = createContext([]); // the team picker's choices: AdminResource gives Fields no other props

export default function AdminResultsPage() {
  const { t } = useTranslation();
  const [teams, setTeams] = useState([]);

  // Results only carry a teamId
  const load = useCallback(async () => {
    const [results, loadedTeams] = await Promise.all([listResults(), listTeams()]);
    setTeams(loadedTeams);
    const names = new Map(loadedTeams.map((team) => [team.id, team.name]));
    return results.map((result) => ({ ...result, teamName: names.get(result.teamId) ?? '' }));
  }, []);

  const texts = {
    title: t('admin.results.title'),
    description: t('admin.results.description'),
    caption: t('admin.results.caption'),
    add: t('admin.results.add'),
    addTitle: t('admin.results.addTitle'),
    editTitle: t('admin.results.editTitle'),
    deleteTitle: t('admin.results.deleteTitle'),
    deleteText: (result) => t('admin.results.deleteText', { name: result.teamName }),
    empty: t('admin.results.empty'),
    moveUp: (result) => t('admin.results.moveUp', { name: result.teamName }),
    moveDown: (result) => t('admin.results.moveDown', { name: result.teamName }),
  };
  // Not sortable: the rows stay in the leaderboard's order
  const columns = [
    { key: 'order', label: t('admin.results.order') },
    { key: 'place', label: t('admin.results.place'), render: (result) => result.place ?? '—' },
    { key: 'teamName', label: t('admin.results.team') },
    { key: 'award', label: t('admin.results.award'), render: (result) => localized(result, 'award') || result.awardEn || '—' },
    { key: 'note', label: t('admin.results.note'), render: (result) => result.note ?? '—' },
  ];

  return (
    <TeamsContext.Provider value={teams}>
      <AdminResource
        texts={texts}
        load={load}
        columns={columns}
        searchText={(result) => [result.teamName, result.awardBg, result.awardEn, result.note].join(' ')}
        toForm={toForm}
        Fields={ResultFields}
        save={saveResult}
        remove={(result) => deleteResult(result.id)}
        reorder={saveOrder}
      />
      <ResultsPublishing />
    </TeamsContext.Provider>
  );
}

function ResultFields({ values, errors, onChange }) {
  const { t } = useTranslation();
  const teams = useContext(TeamsContext);
  const options = teams
    .map((team) => ({ value: team.id, label: team.name }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const input = (name) => ({ value: values[name], onChange: (event) => onChange(name, event.target.value) });

  return (
    <>
      <Field label={t('admin.results.team')} required error={errors.teamId}>
        <Select options={options} placeholder={t('admin.results.chooseTeam')} {...input('teamId')} />
      </Field>
      <Field label={t('admin.results.place')} hint={t('admin.results.placeHint')} error={errors.place}>
        <TextInput type="number" min={1} {...input('place')} />
      </Field>
      <Field label={t('admin.results.awardBg')} error={errors.awardBg}>
        <TextInput maxLength={MAX_AWARD_LENGTH} {...input('awardBg')} />
      </Field>
      <Field label={t('admin.results.awardEn')} hint={t('admin.results.awardEnHint')} error={errors.awardEn}>
        <TextInput maxLength={MAX_AWARD_LENGTH} {...input('awardEn')} />
      </Field>
      <Field label={t('admin.results.note')} hint={t('admin.results.noteHint')} error={errors.note}>
        <TextArea maxLength={MAX_NOTE_LENGTH} {...input('note')} />
      </Field>
      <Field label={t('admin.results.order')} hint={t('admin.results.orderHint')} required error={errors.order}>
        <TextInput type="number" {...input('order')} />
      </Field>
    </>
  );
}

// A new result goes last
function toForm(result, results) {
  return {
    teamId: result?.teamId ?? '',
    place: String(result?.place ?? ''),
    awardBg: result?.awardBg ?? '',
    awardEn: result?.awardEn ?? '',
    note: result?.note ?? '',
    order: String(result?.order ?? Math.max(0, ...results.map((other) => other.order)) + 1),
  };
}

function saveResult(values, result) {
  const body = {
    teamId: values.teamId,
    place: values.place === '' ? null : Number(values.place),
    awardBg: values.awardBg.trim() || null,
    awardEn: values.awardEn.trim() || null,
    note: values.note.trim() || null,
    order: Number(values.order),
  };
  return result ? updateResult(result.id, body) : createResult(body);
}

// Numbers them all from 1: swapping two orders would do nothing for results that share one
async function saveOrder(results) {
  for (const [index, result] of results.entries()) {
    if (result.order !== index + 1) await updateResult(result.id, { order: index + 1 });
  }
}
