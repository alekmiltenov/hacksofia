import { render } from '@testing-library/react';
import { beforeAll, expect, it } from 'vitest';
import i18n from '../../i18n/i18n.js';
import LeaveGuard from './LeaveGuard.jsx';

beforeAll(() => i18n.changeLanguage('en'));

function closeTab() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event;
}

it('asks before the tab is closed or reloaded with unsaved changes', () => {
  render(<LeaveGuard isBlocking>Unsaved</LeaveGuard>);
  expect(closeTab().defaultPrevented).toBe(true);
});

it('lets the tab close when nothing is unsaved', () => {
  render(<LeaveGuard isBlocking={false}>Unsaved</LeaveGuard>);
  expect(closeTab().defaultPrevented).toBe(false);
});
