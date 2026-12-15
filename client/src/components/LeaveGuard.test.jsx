import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, expect, it } from 'vitest';
import i18n from '../i18n/i18n.js';
import LeaveGuard from './LeaveGuard.jsx';

beforeAll(() => i18n.changeLanguage('en'));

function renderGuard(isBlocking) {
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<><Link to="/teams?full=1">Teams</Link><LeaveGuard isBlocking={isBlocking}>Unsaved</LeaveGuard></>} />
        <Route path="/teams" element={<h1>All teams</h1>} />
      </Routes>
    </MemoryRouter>,
  );
}

function closeTab() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

it('asks before the tab is closed or reloaded with unsaved changes', () => {
  renderGuard(true);
  expect(closeTab().defaultPrevented).toBe(true);
});

it('lets the tab close when nothing is unsaved', () => {
  renderGuard(false);
  expect(closeTab().defaultPrevented).toBe(false);
});

it('asks before a link is followed: staying keeps the page, leaving opens the other one', () => {
  renderGuard(true);

  fireEvent.click(screen.getByRole('link', { name: 'Teams' }));
  fireEvent.click(screen.getByRole('button', { name: i18n.t('leaveGuard.cancel') }));
  expect(screen.queryByRole('heading', { name: 'All teams' })).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole('link', { name: 'Teams' }));
  fireEvent.click(screen.getByRole('button', { name: i18n.t('leaveGuard.confirm') }));
  expect(screen.getByRole('heading', { name: 'All teams' })).toBeInTheDocument();
});

it('follows links at once when nothing is unsaved', () => {
  renderGuard(false);
  fireEvent.click(screen.getByRole('link', { name: 'Teams' }));
  expect(screen.getByRole('heading', { name: 'All teams' })).toBeInTheDocument();
});
