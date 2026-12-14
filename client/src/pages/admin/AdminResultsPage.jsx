import { createContext, useCallback, useContext, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listTeams, resultsApi } from '../../api/adminApi.js';
import { localized } from '../../i18n/format.js';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import { BilingualFields, TextField, optionalValues, textValues } from './AdminFields.jsx';
import AdminResource from './AdminResource.jsx';
import ResultsPublishing from './ResultsPublishing.jsx';

// server/API.md, admin results
const MAX_AWARD_LENGTH = 100;
const MAX_NOTE_LENGTH = 300;
const OPTIONAL = ['awardBg', 'awardEn', 'note'];

const TeamsContext = createContext([]); // the team picker's choices: AdminResource gives Fields no other props

export default function AdminResultsPage() {
  const { t } = useTranslation();
  const [teams, setTeams] = useState([]);

  // Results only carry a teamId
  const load = useCallback(async () => {
    const [results, loadedTeams] = await Promise.all([resultsApi.list(), listTeams()]);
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
        remove={resultsApi.remove}
        dialogSize="l"
        reorder={saveOrder}
      />
      <ResultsPublishing />
    </TeamsContext.Provider>
  );
}

function ResultFields(form) {
  const { t } = useTranslation();
  const { values, errors, onChange } = form;
  const teams = useContext(TeamsContext);
  const options = teams
    .map((team) => ({ value: team.id, label: team.name }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return (
    <>
      <Field label={t('admin.results.team')} required error={errors.teamId}>
        <Select
          value={values.teamId}
          placeholder={t('admin.results.chooseTeam')}
          options={options}
          onChange={(event) => onChange('teamId', event.target.value)}
        />
      </Field>
      <TextField {...form} name="place" label={t('admin.results.place')} hint={t('admin.results.placeHint')} type="number" min="1" />
      <BilingualFields {...form} name="award" label={t('admin.results.award')} maxLength={MAX_AWARD_LENGTH} />
      <TextField {...form} name="note" label={t('admin.results.note')} hint={t('admin.results.noteHint')} multiline maxLength={MAX_NOTE_LENGTH} />
      <TextField {...form} name="order" label={t('admin.results.order')} hint={t('admin.results.orderHint')} type="number" required />
    </>
  );
}

// A new result goes last
function toForm(result, results) {
  return {
    ...textValues(result, ['teamId', ...OPTIONAL]),
    place: String(result?.place ?? ''),
    order: String(result?.order ?? Math.max(0, ...results.map((other) => other.order)) + 1),
  };
}

function saveResult(values, result) {
  const order = Number(values.order);
  return resultsApi.save(result, {
    teamId: values.teamId,
    place: values.place === '' ? null : Number(values.place),
    ...optionalValues(values, OPTIONAL),
    // An edit sends it only when changed here: the form's copy can be from before a move that was still saving
    ...(order !== result?.order && { order }),
  });
}

// Numbers them all from 1: swapping two orders would do nothing for results that share one
async function saveOrder(results) {
  for (const [index, result] of results.entries()) {
    if (result.order !== index + 1) await resultsApi.save(result, { order: index + 1 });
  }
}
