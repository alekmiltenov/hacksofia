import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage, skillName } from '../../i18n/format.js';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import Select from '../../ui/Select.jsx';
import Spinner from '../../ui/Spinner.jsx';
import TextInput from '../../ui/TextInput.jsx';
import { SKILLS } from '../account/profile.js';
import PersonCard from './PersonCard.jsx';
import './PeopleView.css';

export default function PeopleView({ data: people, error, loading, onRetry }) {
  const { t } = useTranslation();
  const { user } = useSession();
  const [search, setSearch] = useState('');
  const [skill, setSkill] = useState('');

  if (loading) return <p className="people__status font-mono" role="status"><Spinner label={null} size="s" /> {t('people.loading')}</p>;
  if (error) {
    return (
      <ErrorState title={t('people.loadFailed')} onRetry={onRetry} retryLabel={t('common.retry')}>
        {errorMessage(error.code)}
      </ErrorState>
    );
  }
  if (people.length === 0) return <EmptyState title={t('people.emptyTitle')}>{t('people.emptyText')}</EmptyState>;

  const query = search.trim().toLowerCase();
  const matches = people.filter((person) => (
    (!skill || person.skills.includes(skill))
    && (person.name.toLowerCase().includes(query) || person.school.toLowerCase().includes(query))
  ));

  return (
    <>
      <div className="people__filters">
        <Field label={t('people.search')}>
          <TextInput type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </Field>
        <Field label={t('people.skill')}>
          <Select
            options={[{ value: '', label: t('people.allSkills') }, ...SKILLS.map((key) => ({ value: key, label: skillName(key) }))]}
            value={skill}
            onChange={(event) => setSkill(event.target.value)}
          />
        </Field>
      </div>

      {matches.length === 0 ? (
        <EmptyState title={t('people.noMatchesTitle')}>{t('people.noMatchesText')}</EmptyState>
      ) : (
        <ul className="people__grid">
          {matches.map((person) => <PersonCard key={person.id} person={person} isYou={person.id === user?.id} />)}
        </ul>
      )}
    </>
  );
}
