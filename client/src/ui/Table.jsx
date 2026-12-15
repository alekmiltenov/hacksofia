import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Skeleton from './Skeleton.jsx';
import './Table.css';

const LOADING_ROWS = 3;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// Explicit roles and each cell's `headers` keep the table semantics when the phone layout turns rows into cards.
export default function Table({
  caption,
  columns,
  rows,
  rowKey = 'id',
  loading = false,
  empty = null,
  className = '',
  ...props
}) {
  const { t } = useTranslation();
  const baseId = useId();
  const headerId = (column) => `${baseId}-${column.key}`;
  const [sort, setSort] = useState(null); // { key, direction: 'ascending' | 'descending' }
  const sortColumn = sort && columns.find((column) => column.key === sort.key);
  const shownRows = sortColumn ? sortRows(rows, sortColumn, sort.direction) : rows;

  function toggleSort(key) {
    const direction = sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending';
    setSort({ key, direction });
  }

  return (
    <div className={`ui-table-wrap ${className}`} {...props}>
      <span className="visually-hidden" role="status">{loading ? t('common.loading') : ''}</span>
      <table className="ui-table" role="table" aria-busy={loading || undefined}>
        <caption className="visually-hidden">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => (
              <HeaderCell key={column.key} id={headerId(column)} column={column} sort={sort} onSort={toggleSort} />
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          <BodyRows columns={columns} headerId={headerId} rows={shownRows} rowKey={rowKey} loading={loading} empty={empty} />
        </tbody>
      </table>
    </div>
  );
}

function BodyRows({ columns, headerId, rows, rowKey, loading, empty }) {
  if (loading) {
    return Array.from({ length: LOADING_ROWS }, (_, i) => (
      <tr key={i} role="row" aria-hidden="true">
        {columns.map((column) => (
          <td key={column.key} role="cell" data-label={column.label}><Skeleton width="70%" /></td>
        ))}
      </tr>
    ));
  }
  if (rows.length === 0) {
    return (
      <tr role="row">
        <td role="cell" className="ui-table__full" colSpan={columns.length}>{empty}</td>
      </tr>
    );
  }
  return rows.map((row) => (
    <tr key={row[rowKey]} role="row">
      {columns.map((column) => (
        <td
          key={column.key}
          role="cell"
          headers={headerId(column)}
          data-label={column.label}
          className={column.align === 'end' ? 'ui-table__end' : undefined}
        >
          {column.render ? column.render(row) : row[column.key]}
        </td>
      ))}
    </tr>
  ));
}

function HeaderCell({ id, column, sort, onSort }) {
  const classes = [column.sortable && 'ui-table__sortable', column.align === 'end' && 'ui-table__end'].filter(Boolean).join(' ');
  if (!column.sortable) return <th id={id} role="columnheader" scope="col" className={classes || undefined}>{column.label}</th>;
  const direction = sort?.key === column.key ? sort.direction : undefined;
  return (
    <th id={id} role="columnheader" scope="col" className={classes} aria-sort={direction}>
      <button type="button" className="ui-table__sort" onClick={() => onSort(column.key)}>
        {column.label}
        <span className="ui-table__arrow" aria-hidden="true">{{ ascending: '↑', descending: '↓' }[direction] ?? '↕\uFE0E'}</span>
      </button>
    </th>
  );
}

function sortRows(rows, column, direction) {
  const valueOf = column.sortValue ?? ((row) => row[column.key]);
  const sorted = [...rows].sort((a, b) => collator.compare(String(valueOf(a) ?? ''), String(valueOf(b) ?? '')));
  return direction === 'descending' ? sorted.reverse() : sorted;
}
