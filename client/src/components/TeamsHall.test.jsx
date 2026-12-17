import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { listTeams } from '../api/hackathonApi.js';
import { useEventContent } from '../hooks/useEventContent.jsx';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import TeamsHall from './TeamsHall.jsx';

vi.mock('../api/hackathonApi.js', () => ({ listTeams: vi.fn() }));
vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: vi.fn() }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

const member = (id) => ({ id, name: `Person ${id}` });
const team = (id, name, taken) => ({ id, name, size: 5, openRoles: [], members: Array.from({ length: taken }, (_, i) => member(`${id}${i}`)) });

function renderHall() {
  render(
    <MemoryRouter>
      <TeamsHall />
    </MemoryRouter>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(listTeams).mockReset();
  vi.mocked(useEventContent).mockReturnValue({ signUp: { isOpen: true } });
  vi.mocked(useSession).mockReturnValue({ user: null });
});

it('says it is loading under the section heading', () => {
  vi.mocked(listTeams).mockReturnValue(new Promise(() => {}));
  renderHall();

  expect(screen.getByRole('heading', { level: 2, name: 'TEAMS' })).toBeInTheDocument();
  expect(screen.getByText('LOADING THE HALL…')).toBeInTheDocument();
});

it('raises an alert when the teams cannot load', async () => {
  vi.mocked(listTeams).mockRejectedValue(new Error('down'));
  renderHall();

  expect(await screen.findByRole('alert')).toHaveTextContent('COULDN’T LOAD TEAMS');
});

it('links a team with open seats and both ways in', async () => {
  vi.mocked(listTeams).mockResolvedValue([team('t1', 'Null Pointers', 2)]);
  renderHall();

  expect(await screen.findByRole('link', { name: 'VIEW →' })).toHaveAttribute('href', '/teams/t1');
  expect(screen.getByRole('link', { name: 'SEE 1 TEAM →' })).toHaveAttribute('href', '/teams');
  expect(screen.getByRole('link', { name: 'SIGN UP TO JOIN' })).toHaveAttribute('href', '/#register');
});

it('offers no sign-up to someone who is signed in', async () => {
  vi.mocked(useSession).mockReturnValue({ user: { id: 'u1' } });
  vi.mocked(listTeams).mockResolvedValue([team('t1', 'Null Pointers', 2)]);
  renderHall();

  expect(await screen.findByRole('link', { name: 'SEE 1 TEAM →' })).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'SIGN UP TO JOIN' })).not.toBeInTheDocument();
});

it('says so when every team is full', async () => {
  vi.mocked(listTeams).mockResolvedValue([team('t1', 'Full House', 5)]);
  renderHall();

  expect(await screen.findByText('Every team is full right now. Start your own.')).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: 'VIEW →' })).not.toBeInTheDocument();
});

it.each([
  [true, 'SIGN UP TO JOIN'],
  [false, 'SIGN IN'],
])('labels the sign-up button for sign-ups open = %s', async (isOpen, label) => {
  vi.mocked(useEventContent).mockReturnValue({ signUp: { isOpen } });
  vi.mocked(listTeams).mockResolvedValue([team('a', 'Alpha', 2)]);
  renderHall();

  expect(await screen.findByRole('link', { name: label })).toHaveAttribute('href', '/#register');
});

it('loads the teams again on TRY AGAIN', async () => {
  vi.mocked(listTeams).mockRejectedValueOnce(new Error('down')).mockResolvedValue([team('t1', 'Null Pointers', 2)]);
  renderHall();

  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByRole('link', { name: 'VIEW →' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(listTeams).toHaveBeenCalledTimes(2);
});
