import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatDate } from '../../i18n/format.js';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import Card from '../../ui/Card.jsx';
import Table from '../../ui/Table.jsx';
import { diffFields, formatValue, hasErasedValues, targetLabel } from './logEntries.js';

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
            {t('admin.log.by', { name: adminName })} ·{' '}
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
    // A snapshot's own id stays an id: written as the name it would look like the name field
    <span className={row.isChanged ? 'admin-log__changed' : undefined}>
      {formatValue(row[side], row.field === 'id' ? NO_NAMES : names)}
    </span>
  );
  const columns = [
    {
      key: 'field',
      label: t('admin.log.field'),
      // The word, not just the colour, says which fields changed
      render: (row) => (
        <span className="admin-log__field">
          {row.field}
          {row.isChanged && <Badge>{t('admin.log.changed')}</Badge>}
        </span>
      ),
    },
    { key: 'before', label: t('admin.log.before'), render: value('before') },
    { key: 'after', label: t('admin.log.after'), render: value('after') },
  ];
  const rows = diffFields(entry.before, entry.after);
  return (
    <>
      <p className="admin-log__id">ID: {entry.targetId}</p>
      {hasErasedValues(rows) && <p className="admin-log__erased">{t('admin.log.erasedNote')}</p>}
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
