import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import Tabs from './Tabs.jsx';

const TABS = [
  { id: 'users', label: 'Users', content: 'All users' },
  { id: 'teams', label: 'Teams', content: 'All teams' },
  { id: 'log', label: 'Log', content: 'Admin log' },
];

function AdminTabs() {
  const [tab, setTab] = useState('users');
  return <Tabs label="Admin" tabs={TABS} value={tab} onChange={setTab} />;
}

describe('Tabs', () => {
  it('shows the open tab’s panel, labelled by that tab', () => {
    render(<AdminTabs />);
    expect(screen.getByRole('tablist', { name: 'Admin' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Users' })).toHaveTextContent('All users');
  });

  it('lets only the open tab be reached with Tab', () => {
    render(<AdminTabs />);
    expect(screen.getByRole('tab', { name: 'Users' })).toHaveAttribute('tabindex', '0');
    expect(screen.getByRole('tab', { name: 'Teams' })).toHaveAttribute('tabindex', '-1');
  });

  it('moves with the arrow keys, wrapping at the ends, and jumps with Home and End', async () => {
    const user = userEvent.setup();
    render(<AdminTabs />);
    await user.click(screen.getByRole('tab', { name: 'Users' }));

    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Teams' })).toHaveFocus();
    expect(screen.getByRole('tabpanel')).toHaveTextContent('All teams');

    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Log' })).toHaveFocus(); // wrapped from the first to the last

    await user.keyboard('{Home}');
    expect(screen.getByRole('tab', { name: 'Users' })).toHaveAttribute('aria-selected', 'true');
    await user.keyboard('{End}');
    expect(screen.getByRole('tabpanel', { name: 'Log' })).toHaveTextContent('Admin log');
  });

  it('starts each tab fresh, even when two tabs show the same form', async () => {
    const user = userEvent.setup();
    function TeamTabs() {
      const [tab, setTab] = useState('a');
      const note = <input aria-label="Note" />;
      const tabs = [{ id: 'a', label: 'Team A', content: note }, { id: 'b', label: 'Team B', content: note }];
      return <Tabs label="Teams" tabs={tabs} value={tab} onChange={setTab} />;
    }
    render(<TeamTabs />);
    await user.type(screen.getByRole('textbox', { name: 'Note' }), 'Team A draft');
    await user.click(screen.getByRole('tab', { name: 'Team B' }));
    expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('');
    expect(screen.getByRole('tab', { name: 'Team B' })).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
  });

  it('opens a tab on click', async () => {
    render(<AdminTabs />);
    await userEvent.click(screen.getByRole('tab', { name: 'Log' }));
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Admin log');
  });
});
