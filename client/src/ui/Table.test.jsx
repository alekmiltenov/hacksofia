import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import EmptyState from './EmptyState.jsx';
import Table from './Table.jsx';

const COLUMNS = [
  { key: 'name', label: 'Name', sortable: true },
  { key: 'members', label: 'Members', sortable: true, align: 'end' },
  { key: 'track', label: 'Track', render: (team) => team.track.toUpperCase() },
];
const TEAMS = [
  { id: 'b', name: 'Null Pointers', members: 10, track: 'ai' },
  { id: 'a', name: 'Rakia Overflow', members: 9, track: 'web' },
  { id: 'c', name: 'Async Owls', members: 2, track: 'web' },
];

const firstColumn = () => screen.getAllByRole('row').slice(1).map((row) => within(row).getAllByRole('cell')[0].textContent);

describe('Table', () => {
  it('has a caption, column headers and cells, using render where given', () => {
    render(<Table caption="Teams" columns={COLUMNS} rows={TEAMS} />);
    expect(screen.getByRole('table', { name: 'Teams' })).toBeInTheDocument();
    expect(screen.getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Name↕\uFE0E', 'Members↕\uFE0E', 'Track']);
    expect(screen.getAllByRole('cell', { name: 'AI' })).toHaveLength(1);
  });

  it('ties every cell to its column header, sortable or not, for the phone card layout', () => {
    render(<Table caption="Teams" columns={COLUMNS} rows={TEAMS} />);
    const headers = screen.getAllByRole('columnheader');
    const cells = within(screen.getAllByRole('row')[1]).getAllByRole('cell');
    cells.forEach((cell, i) => {
      expect(cell).toHaveAttribute('headers', headers[i].id);
      expect(cell).toHaveAttribute('data-label', COLUMNS[i].label);
    });
  });

  it('on phones keeps every header and the visible labels readable by screen readers', () => {
    const css = readFileSync('src/ui/Table.css', 'utf8'); // jsdom doesn't apply media queries
    const phone = css.slice(css.indexOf('@media (max-width: 640px)'));
    expect(phone).toContain('.ui-table th');
    expect(phone).not.toMatch(/th[^{]*\{[^}]*display:\s*none/); // would drop non-sortable headers
    expect(phone).not.toMatch(/content:[^;]*\//); // alt text after / would replace the label
  });

  it('sorts by a column, ascending then descending, numbers as numbers', async () => {
    const user = userEvent.setup();
    render(<Table caption="Teams" columns={COLUMNS} rows={TEAMS} />);
    expect(firstColumn()).toEqual(['Null Pointers', 'Rakia Overflow', 'Async Owls']);

    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(firstColumn()).toEqual(['Async Owls', 'Null Pointers', 'Rakia Overflow']);
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending');

    await user.click(screen.getByRole('button', { name: 'Name' }));
    expect(screen.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'descending');
    expect(firstColumn()).toEqual(['Rakia Overflow', 'Null Pointers', 'Async Owls']);

    await user.click(screen.getByRole('button', { name: 'Members' }));
    expect(firstColumn()).toEqual(['Async Owls', 'Rakia Overflow', 'Null Pointers']); // 2, 9, 10
    expect(screen.getByRole('columnheader', { name: 'Name' })).not.toHaveAttribute('aria-sort');
  });

  it('shows the empty state when there are no rows', () => {
    render(<Table caption="Teams" columns={COLUMNS} rows={[]} empty={<EmptyState title="No teams yet" />} />);
    expect(screen.getByText('No teams yet')).toBeInTheDocument();
  });

  it('while loading, says so and hides the placeholder rows', () => {
    render(<Table caption="Teams" columns={COLUMNS} rows={TEAMS} loading />);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    expect(screen.getByRole('table')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Null Pointers')).not.toBeInTheDocument();
  });
});
