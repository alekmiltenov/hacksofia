import { useState } from 'react';
import Skeleton from './Skeleton.jsx';
import './Table.css';

const LOADING_ROWS = 3;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

// A list of records (admin users, teams, join requests). On phones each row becomes a card of label: value lines.
// caption: what the table is (screen readers only; the Section title above it is the visible one).
// columns: [{ key, label, render?(row), sortable?, sortValue?(row), align?: 'end' }]. rows: the records.
// rowKey: the field that identifies a row ('id'). loading: placeholder rows. empty: what to show with no rows.
// Explicit roles keep the table semantics when the phone layout changes how the cells display.
export default function Table({ caption, columns, rows, rowKey = 'id', loading = false, empty = null, loadingLabel = 'Loading' }) {
  const [sort, setSort] = useState(null); // { key, direction: 'ascending' | 'descending' }
  const sortColumn = sort && columns.find((column) => column.key === sort.key);
  const shownRows = sortColumn ? sortRows(rows, sortColumn, sort.direction) : rows;

  function toggleSort(key) {
    const direction = sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending';
    setSort({ key, direction });
  }

  return (
    <div className="ui-table-wrap">
      <span className="visually-hidden" role="status">{loading ? loadingLabel : ''}</span>
      <table className="ui-table" role="table" aria-busy={loading || undefined}>
        <caption className="visually-hidden">{caption}</caption>
        <thead role="rowgroup">
          <tr role="row">
            {columns.map((column) => (
              <HeaderCell key={column.key} column={column} sort={sort} onSort={toggleSort} />
            ))}
          </tr>
        </thead>
        <tbody role="rowgroup">
          <BodyRows columns={columns} rows={shownRows} rowKey={rowKey} loading={loading} empty={empty} />
        </tbody>
      </table>
    </div>
  );
}

function BodyRows({ columns, rows, rowKey, loading, empty }) {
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
        <td key={column.key} role="cell" data-label={column.label} className={column.align === 'end' ? 'ui-table__end' : undefined}>
          {column.render ? column.render(row) : row[column.key]}
        </td>
      ))}
    </tr>
  ));
}

function HeaderCell({ column, sort, onSort }) {
  const classes = [column.sortable && 'ui-table__sortable', column.align === 'end' && 'ui-table__end'].filter(Boolean).join(' ');
  if (!column.sortable) return <th role="columnheader" scope="col" className={classes || undefined}>{column.label}</th>;
  const direction = sort?.key === column.key ? sort.direction : undefined;
  return (
    <th role="columnheader" scope="col" className={classes} aria-sort={direction}>
      <button type="button" className="ui-table__sort" onClick={() => onSort(column.key)}>
        {column.label}
        <span className="ui-table__arrow" aria-hidden="true">{{ ascending: '↑', descending: '↓' }[direction] ?? '↕'}</span>
      </button>
    </th>
  );
}

function sortRows(rows, column, direction) {
  const valueOf = column.sortValue ?? ((row) => row[column.key]);
  const sorted = [...rows].sort((a, b) => collator.compare(String(valueOf(a) ?? ''), String(valueOf(b) ?? '')));
  return direction === 'descending' ? sorted.reverse() : sorted;
}
