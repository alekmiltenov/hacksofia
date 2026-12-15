import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { listLogEntries, listUsers } from '../../api/adminApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage } from '../../i18n/format.js';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Field from '../../ui/Field.jsx';
import PageHeader from '../../ui/PageHeader.jsx';
import Select from '../../ui/Select.jsx';
import Spinner from '../../ui/Spinner.jsx';
import LogEntry from './LogEntry.jsx';
import { isAutomatic, namesById, targetLabel } from './logEntries.js';
import './AdminLog.css';

const NO_FILTERS = { action: '', target: '', admin: '' };

// Entries can hold private data (emails, phones), so they live in this page's state only and are never stored.
export default function AdminLogPage() {
  const { t } = useTranslation();
  const [attempt, setAttempt] = useState(0);
  const { data, error } = useApi(loadLog, [attempt]);

  return (
    <>
      <PageHeader eyebrow={t('admin.eyebrow')} title={t('admin.log.title')} description={t('admin.log.description')} />
      {error && (
        <ErrorState title={t('admin.log.loadFailed')} retryLabel={t('admin.retry')} onRetry={() => setAttempt(attempt + 1)}>
          {errorMessage(error.code)}
        </ErrorState>
      )}
      {!error && !data && <Spinner label={t('admin.loading')} />}
      {data && <LogList entries={data.entries} names={data.names} />}
    </>
  );
}

function LogList({ entries, names }) {
  const { t } = useTranslation();
  const [filters, setFilters] = useState(NO_FILTERS);
  if (entries.length === 0) return <EmptyState title={t('admin.log.empty')} />;

  const adminName = (entry) => {
    if (isAutomatic(entry)) return t('admin.log.automatic');
    // An account that hasn't filled in its profile has no name but still exists
    if (!names.has(entry.adminId)) return t('admin.log.deletedAccount', { id: entry.adminId });
    return names.get(entry.adminId) || t('common.unnamed');
  };
  const shownEntries = entries.filter(
    (entry) =>
      (!filters.action || entry.action === filters.action) &&
      // "team" shows every team, "team:<id>" just that one
      (!filters.target || [entry.targetType, `${entry.targetType}:${entry.targetId}`].includes(filters.target)) &&
      (!filters.admin || entry.adminId === filters.admin),
  );
  const options = {
    action: toOptions(entries.map(({ action }) => [action, t(`admin.log.actions.${action}`, action)])),
    target: toOptions(
      entries.flatMap((entry) => {
        const type = t(`admin.log.targets.${entry.targetType}`, entry.targetType);
        const all = [entry.targetType, t('admin.log.allOfType', { type })];
        if (entry.targetType === 'settings') return [all];
        return [all, [`${entry.targetType}:${entry.targetId}`, targetLabel(entry, names)]];
      }),
    ),
    admin: toOptions(entries.map((entry) => [entry.adminId, adminName(entry)])),
  };

  return (
    <>
      <div className="admin-log__filters">
        {Object.keys(NO_FILTERS).map((filter) => (
          <Field key={filter} label={t(`admin.log.filters.${filter}`)}>
            <Select
              value={filters[filter]}
              options={[{ value: '', label: t('admin.log.all') }, ...options[filter]]}
              onChange={(event) => setFilters({ ...filters, [filter]: event.target.value })}
            />
          </Field>
        ))}
      </div>
      <p className="admin-log__count" role="status">{t('admin.log.count', { count: shownEntries.length })}</p>
      {shownEntries.length === 0 ? (
        <EmptyState title={t('admin.log.noMatches')} />
      ) : (
        <ol className="admin-log__list">
          {shownEntries.map((entry) => (
            <LogEntry key={entry.id} entry={entry} adminName={adminName(entry)} names={names} />
          ))}
        </ol>
      )}
    </>
  );
}

async function loadLog() {
  // The accounts turn the ids in the entries into names
  const [entries, users] = await Promise.all([listLogEntries(), listUsers()]);
  return { entries, names: namesById(entries, users) };
}

// [value, label] pairs → Select options, one per value, in label order
function toOptions(pairs) {
  return [...new Map(pairs)]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.label.localeCompare(b.label));
}
