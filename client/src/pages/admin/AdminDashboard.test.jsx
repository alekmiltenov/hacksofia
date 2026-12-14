import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { getIncompleteTeams, listTeams, listUsers } from '../../api/adminApi.js';
import i18n from '../../i18n/i18n.js';
import AdminDashboard from './AdminDashboard.jsx';

vi.mock('../../api/adminApi.js', async (importOriginal) => ({
  ...(await importOriginal()),
  getIncompleteTeams: vi.fn(),
  listTeams: vi.fn(),
  listUsers: vi.fn(),
}));

const USERS = [{ isProfileComplete: true }, { isProfileComplete: true }, { isProfileComplete: false }];

// Each count is a <dt> label followed by its <dd> value
function counts() {
  const values = screen.getAllByRole('definition').map((value) => value.textContent);
  return Object.fromEntries(screen.getAllByRole('term').map((label, i) => [label.textContent, values[i]]));
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listUsers).mockReset().mockResolvedValue(USERS);
  vi.mocked(listTeams).mockReset().mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
  vi.mocked(getIncompleteTeams).mockReset().mockResolvedValue({ teams: [{ id: 't2' }], teamlessParticipants: [{ id: 'u3' }] });
});

it('counts accounts, complete profiles, teams, teamless people and incomplete teams', async () => {
  render(<AdminDashboard />);

  await screen.findAllByText('3');
  expect(counts()).toEqual({
    Accounts: '3',
    'Complete profiles': '2',
    Teams: '2',
    'Participants without a team': '1',
    'Incomplete teams': '1',
  });
  expect(screen.getByRole('link', { name: 'PARTICIPANTS · CSV' })).toHaveAttribute('href', expect.stringMatching(/\/admin\/export\/participants\.csv$/));
  expect(screen.getByRole('link', { name: 'TEAMS · CSV' })).toHaveAttribute('href', expect.stringMatching(/\/admin\/export\/teams\.csv$/));
});

it('explains a failed load and tries again', async () => {
  vi.mocked(listUsers).mockRejectedValueOnce({ code: 'forbidden' });
  render(<AdminDashboard />);

  expect(await screen.findByRole('alert')).toHaveTextContent('You don’t have permission to do this.');
  await userEvent.click(screen.getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findAllByText('3')).not.toHaveLength(0);
  expect(listUsers).toHaveBeenCalledTimes(2);
});
