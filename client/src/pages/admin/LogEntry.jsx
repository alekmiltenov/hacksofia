import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import Table from '../../ui/Table.jsx';
import { changedFields, formatValue, isAutomatic, isErased, targetLabel } from './logEntries.js';

const NO_NAMES = new Map();

/** One change: who did what to what and when, with the before/after comparison behind a button. */
export default function LogEntry({ entry, adminName, names }) {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const headId = useId();
  const detailsId = useId();
  const action = t(`admin.log.actions.${entry.action}`, entry.action);
  const target = targetLabel(entry, names);

  return (
    <Card as="li" className="admin-log__entry">
      <div className="admin-log__head">
        <div id={headId} className="admin-log__summary">
          <p className="admin-log__what">
            <Badge tone="outline">{action}</Badge> {target}
          </p>
          <p className="admin-log__who">
            {isAutomatic(entry) ? adminName : t('admin.log.by', { name: adminName })} ·{' '}
            <time dateTime={entry.createdAt}>{formatDate(entry.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}</time>
          </p>
        </div>
        <Button
          size="s"
          variant="outline"
          aria-expanded={isOpen}
          aria-controls={detailsId}
          aria-describedby={headId}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? t('admin.log.hide') : t('admin.log.show')}
        </Button>
      </div>
      <div id={detailsId} hidden={!isOpen}>
        {isOpen && <LogDiff entry={entry} names={names} caption={`${action}: ${target}`} />}
      </div>
    </Card>
  );
}

function LogDiff({ entry, names, caption }) {
  const { t } = useTranslation();
  const value = (side) => (row) => (
    row.field === 'failed' ? (
      <FailedTeams teams={row[side]} />
    ) : row.field === 'replaced' ? (
      <ReplacedCommits teams={row[side]} />
    ) : row.field === 'resultIds' ? (
      // A result without an award has no name: a short id keeps the cell narrow
      formatValue(row[side]?.map((id) => names.get(id) ?? id.slice(0, 8)), NO_NAMES)
    ) : (
      // A snapshot's own id stays an id: written as the name it would look like the name field
      formatValue(row[side], row.field === 'id' ? NO_NAMES : names)
    )
  );
  const columns = [
    { key: 'field', label: t('admin.log.field'), render: (row) => <span className="admin-log__field">{row.field}</span> },
    { key: 'before', label: t('admin.log.before'), render: value('before') },
    { key: 'after', label: t('admin.log.after'), render: value('after') },
  ];
  const rows = changedFields(entry.before, entry.after);
  return (
    <>
      {/* A snapshot run's id is its deadline, already shown as the target */}
      {entry.targetType !== 'snapshot' && <p className="admin-log__id">ID: {entry.targetId}</p>}
      {rows.some(isErased) && <p className="admin-log__erased">{t('admin.log.erasedNote')}</p>}
      <Table
        className="admin-log__diff"
        caption={caption}
        columns={columns}
        rows={rows}
        rowKey="field"
        empty={<p>{t('admin.log.noChanges')}</p>}
      />
    </>
  );
}

// The commits a snapshot run replaced, short like on GitHub, so they can be put back
function ReplacedCommits({ teams }) {
  const { t } = useTranslation();
  if (!teams?.length) return '—';
  return (
    <ul className="admin-log__failed">
      {teams.map((team) => (
        <li key={team.teamId}>{t('admin.log.replacedCommit', { name: team.name, sha: team.sha.slice(0, 7) })}</li>
      ))}
    </ul>
  );
}

// The teams a snapshot run couldn't record. Most runs record every team, and none reads better than []
function FailedTeams({ teams }) {
  const { t } = useTranslation();
  if (!teams?.length) return '—';
  return (
    <ul className="admin-log__failed">
      {teams.map((team) => (
        <li key={team.teamId}>
          {team.name}: {t(`admin.log.reasons.${team.reason}`, team.reason)}
        </li>
      ))}
    </ul>
  );
}
