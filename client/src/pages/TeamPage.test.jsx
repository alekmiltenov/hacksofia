import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { toTeam } from '../api/adapters.js';
import { ApiError } from '../api/client.js';
import { getMe, getTeam, requestToJoin } from '../api/hackathonApi.js';
import { updateTeam } from '../api/teamApi.js';
import { SessionProvider } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import { ToastProvider } from '../ui/Toast.jsx';
import { doodleMask, encodeDoodle } from '../utils/doodle.js';
import { silhouetteDoodle } from '../utils/figure.js';
import TeamPage from './TeamPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({
  cancelJoinRequest: vi.fn(),
  getEventSettings: vi.fn(() => Promise.resolve({})),
  getMe: vi.fn(),
  getMentors: vi.fn(() => Promise.resolve([])),
  getTeam: vi.fn(),
  getTracks: vi.fn(() => Promise.resolve([])),
  listPeopleLookingForTeam: vi.fn(() => Promise.resolve([])),
  requestToJoin: vi.fn(),
  signOut: vi.fn(),
}));
vi.mock('../api/teamApi.js', () => ({
  leaveTeam: vi.fn(),
  listInvitations: vi.fn(() => Promise.resolve([])),
  listJoinRequests: vi.fn(() => Promise.resolve([])),
  updateTeam: vi.fn(),
}));

const SIGNED_OUT = { user: null, team: null, joinRequests: [], invitations: [] };
const SIGNED_IN = { ...SIGNED_OUT, user: { id: 'u1', name: 'Ana', isProfileComplete: true } };
const TEAM = {
  id: 't1',
  name: 'Rakia',
  track: null,
  pitch: '',
  stack: [],
  members: [{ id: 'u9', name: 'Bo Ivanov', role: 'backend', skills: ['backend'], isLeader: true }],
  openRoles: [],
  project: { title: null, description: null, repoUrl: null, websiteUrl: null },
  size: 3,
};
const TEAM_WITH_PROJECT = {
  ...TEAM,
  project: { title: 'Bus map', description: 'Live buses.\nSee https://example.test', repoUrl: 'https://github.com/rakia/bus', websiteUrl: 'https://bus.example.test' },
  mentor: { id: 'm1', name: 'Mila Petrova', company: 'Example Ltd', expertiseBg: 'Карти', expertiseEn: 'Maps', contact: null, photoUrl: null },
};

const avatar = encodeDoodle(silhouetteDoodle());

function renderPage() {
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={['/teams/t1']}>
        <Link to="/teams/t2">next team</Link>
        <ToastProvider>
          <Routes>
            <Route path="/teams/:teamId" element={<TeamPage />} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </SessionProvider>,
  );
}

beforeAll(() => i18n.changeLanguage('en'));

beforeEach(() => {
  vi.mocked(getMe).mockReset().mockResolvedValue(SIGNED_IN);
  vi.mocked(getTeam).mockReset().mockResolvedValue(TEAM);
  vi.mocked(requestToJoin).mockReset();
});

it('titles the tab with the team name', async () => {
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });
  await waitFor(() => expect(document.title).toBe('Rakia · HackSofia'));
});

it('loads the team again when a request finds it deleted, and shows that it is gone', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });
  vi.mocked(getTeam).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Team not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'ALL TEAMS →' })).toHaveAttribute('href', '/teams');
  expect(screen.queryByRole('button', { name: /Request to join, open role/ })).not.toBeInTheDocument();
});

it('drops the request error once OPEN MY TEAM has gone to the person’s own team', async () => {
  vi.mocked(requestToJoin).mockRejectedValue(new ApiError(409, 'already_in_team', 'in a team'));
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });
  const mine = { ...TEAM, id: 't2', name: 'Mine' };
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: mine });
  vi.mocked(getTeam).mockResolvedValue(mine);

  await userEvent.click(screen.getByRole('button', { name: 'REQUEST TO JOIN →' }));
  await userEvent.click(await screen.findByRole('link', { name: 'OPEN MY TEAM →' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Mine' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('keeps a late answer about one team off the next team’s page', async () => {
  let failRequest;
  vi.mocked(requestToJoin).mockReturnValue(new Promise((resolve, reject) => (failRequest = reject)));
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'REQUEST TO JOIN →' }));
  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, id: 't2', name: 'Night Owls' });
  await userEvent.click(screen.getByRole('link', { name: 'next team' }));
  await screen.findByRole('heading', { level: 1, name: 'Night Owls' });

  await act(async () => failRequest(new ApiError(404, 'not_found', 'gone')));

  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  expect(getTeam).toHaveBeenCalledTimes(2); // once for each team
});

it('keeps the page and what was typed in the team tools when a save and the reload after it both fail', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: TEAM_WITH_PROJECT });
  vi.mocked(getTeam).mockResolvedValue(TEAM_WITH_PROJECT);
  renderPage();
  await userEvent.type(await screen.findByLabelText('Project title'), ' 2');
  for (const call of [updateTeam, getTeam]) vi.mocked(call).mockRejectedValue(new TypeError('Failed to fetch'));
  await userEvent.click(screen.getByRole('button', { name: 'SAVE PROJECT' }));

  await waitFor(() => expect(getTeam).toHaveBeenCalledTimes(2));
  expect(screen.getByText(i18n.t('errors.network'))).toBeInTheDocument();
  expect(screen.getByRole('heading', { level: 1, name: 'Rakia' })).toBeInTheDocument();
  expect(screen.getByLabelText('Project title')).toHaveValue('Bus map 2');
});

it('takes the leader tools away after a handover in another tab, even if loading the team again fails', async () => {
  const [bo] = TEAM.members;
  const ana = { id: 'u1', name: 'Ana', role: '', skills: [], isLeader: true };
  const myTeam = { ...TEAM_WITH_PROJECT, members: [ana, { ...bo, isLeader: false }] };
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: myTeam });
  vi.mocked(getTeam).mockResolvedValue(myTeam);
  renderPage();
  await userEvent.type(await screen.findByLabelText('Project title'), ' 2');
  await userEvent.type(screen.getByLabelText('Team name'), 'X');
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: { ...myTeam, members: [{ ...ana, isLeader: false }, bo] } });
  vi.mocked(getTeam).mockRejectedValue(new ApiError(500, 'internal_error', 'oops'));
  vi.mocked(updateTeam).mockRejectedValue(new ApiError(403, 'forbidden', 'no'));
  await userEvent.click(screen.getByRole('button', { name: 'SAVE SETTINGS' }));

  await waitFor(() => expect(screen.queryByRole('button', { name: 'SAVE SETTINGS' })).not.toBeInTheDocument());
  expect(screen.getByLabelText('Project title')).toHaveValue('Bus map 2');
});

it('shows that the team is gone when it was deleted before LEAVE TEAM was pressed', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: TEAM_WITH_PROJECT });
  vi.mocked(getTeam).mockResolvedValue(TEAM_WITH_PROJECT);
  renderPage();
  const leave = await screen.findByRole('button', { name: 'LEAVE TEAM' });
  vi.mocked(getTeam).mockRejectedValue(new ApiError(404, 'not_found', 'gone'));
  await userEvent.click(leave);

  expect(await screen.findByRole('heading', { level: 1, name: 'Team not found' })).toBeInTheDocument();
});

it('shows the team as joined when the session says a leader accepted this person’s request', async () => {
  renderPage();
  await screen.findAllByText('WANTED');
  const ana = { id: 'u1', name: 'Ana', role: '', skills: [], isLeader: false };
  const joined = { ...TEAM, members: [...TEAM.members, ana] };
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: joined });
  vi.mocked(getTeam).mockResolvedValue(joined);
  await act(async () => document.dispatchEvent(new Event('visibilitychange')));

  expect(await screen.findByText(/^2\/3 /)).toBeInTheDocument();
  expect(screen.getAllByText('WANTED')).toHaveLength(1);
});

it('shows who joined and who leads now when the tab is shown again, and loads nothing when that is unchanged', async () => {
  const showTabAgain = () => act(async () => document.dispatchEvent(new Event('visibilitychange')));
  const [bo] = TEAM.members;
  const ana = { id: 'u1', name: 'Ana', role: '', skills: [], isLeader: false };
  const vera = { id: 'u2', name: 'Vera', role: '', skills: [], isLeader: false };
  const answerWith = (members) => {
    vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: { ...TEAM, members } });
    vi.mocked(getTeam).mockResolvedValue({ ...TEAM, members });
  };
  answerWith([bo, ana]);
  renderPage();
  await screen.findByRole('button', { name: 'LEAVE TEAM' });

  await showTabAgain();
  expect(getTeam).toHaveBeenCalledTimes(1);

  answerWith([bo, ana, vera]);
  await showTabAgain();
  expect(await screen.findByRole('link', { name: 'Vera' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'SAVE SETTINGS' })).not.toBeInTheDocument();

  answerWith([{ ...ana, isLeader: true }, { ...bo, isLeader: false }, vera]);
  await showTabAgain();
  expect(await screen.findByRole('button', { name: 'SAVE SETTINGS' })).toBeInTheDocument();
});

it('offers open spots to someone without a team', async () => {
  renderPage();
  expect(await screen.findAllByRole('button', { name: 'Request to join, open role: ANY ROLE' })).toHaveLength(2);
});

it('only shows open spots to someone with a team, as their request could never work', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: { id: 't2', name: 'Mine' } });
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });

  await waitFor(() => expect(screen.queryByRole('button')).not.toBeInTheDocument()); // once the session has loaded
  expect(screen.getAllByText('WANTED')).toHaveLength(2);
});

it("stands each member who drew a doodle in the lineup as it, and the others as the plain figure", async () => {
  vi.mocked(getTeam).mockResolvedValue(toTeam({
    id: 't1',
    name: 'Night Owls',
    leaderId: 'a',
    members: [{ id: 'a', name: 'Ana Petrova', skills: ['design'], avatar }, { id: 'b', name: 'Boris Kolev', skills: ['backend'], avatar: null }],
    stack: [],
    openRoles: [],
    project: {},
  }));
  renderPage();

  const ana = await screen.findByRole('link', { name: /^Ana Petrova/ });
  const boris = screen.getByRole('link', { name: /^Boris Kolev/ });
  expect(ana.querySelector('.lineup__figure')).toHaveClass('lineup__figure--doodle');
  expect(ana.querySelector('.lineup__figure').style.maskImage).toBe(doodleMask(avatar));
  expect(boris.querySelector('.lineup__figure')).not.toHaveClass('lineup__figure--doodle');
  expect(boris.querySelector('.lineup__figure').style.maskImage).toMatch(/^url\("data:image\/svg\+xml,/);
});

it('shows visitors the project’s description and links, and the mentor', async () => {
  vi.mocked(getMe).mockResolvedValue(SIGNED_OUT);
  vi.mocked(getTeam).mockResolvedValue(TEAM_WITH_PROJECT);
  renderPage();

  const project = within(await screen.findByRole('region', { name: 'Project' }));
  expect(project.getByText(/Live buses/).textContent).toBe('Live buses.\nSee https://example.test');
  expect(project.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual(['https://github.com/rakia/bus', 'https://bus.example.test']);
  const mentor = within(screen.getByRole('region', { name: 'Mentor' }));
  expect(mentor.getByRole('heading', { name: 'Mila Petrova' })).toBeInTheDocument();
  expect(mentor.getByText('Example Ltd')).toBeInTheDocument();
  expect(mentor.getByText('Maps')).toBeInTheDocument();
});

it('shows members their project and mentor only once, in the team tools', async () => {
  vi.mocked(getMe).mockResolvedValue({ ...SIGNED_IN, team: TEAM_WITH_PROJECT });
  vi.mocked(getTeam).mockResolvedValue(TEAM_WITH_PROJECT);
  renderPage();

  expect(await screen.findByRole('button', { name: 'SAVE PROJECT' })).toBeInTheDocument();
  expect(screen.getAllByRole('region', { name: 'Project' })).toHaveLength(1);
  expect(screen.getAllByRole('region', { name: 'Mentor' })).toHaveLength(1);
});

it('leaves out the project and mentor that aren’t set', async () => {
  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, project: { title: 'Bus map', description: null, repoUrl: null, websiteUrl: null }, mentor: null });
  renderPage();
  await screen.findByRole('heading', { level: 1, name: 'Rakia' });

  expect(screen.queryByRole('region')).not.toBeInTheDocument();
});

it('lists every open role in full, even with fewer spots than roles, until the team is full', async () => {
  const openRoles = ['Machine learning engineer vision', 'Designer', 'Pitcher'];
  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, openRoles });
  renderPage();
  const list = await screen.findByRole('list', { name: 'OPEN ROLES' });
  expect(within(list).getAllByRole('listitem').map((item) => item.textContent)).toEqual(openRoles);

  vi.mocked(getTeam).mockResolvedValue({ ...TEAM, id: 't2', name: 'Night Owls', openRoles, size: 1 });
  await userEvent.click(screen.getByRole('link', { name: 'next team' }));
  await screen.findByRole('heading', { level: 1, name: 'Night Owls' });
  expect(screen.queryByRole('list', { name: 'OPEN ROLES' })).not.toBeInTheDocument();
});

it('loads only the team again on TRY AGAIN', async () => {
  vi.mocked(getTeam).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(TEAM);
  renderPage();

  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByRole('heading', { level: 1, name: 'Rakia' })).toBeInTheDocument();
  expect(getTeam).toHaveBeenCalledTimes(2);
  expect(getMe).toHaveBeenCalledTimes(1);
});

it('loads the session again too when it failed with the team, so a member gets their tools back', async () => {
  vi.mocked(getMe).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue({ ...SIGNED_IN, team: TEAM_WITH_PROJECT });
  vi.mocked(getTeam).mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(TEAM_WITH_PROJECT);
  renderPage();

  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByRole('button', { name: 'SAVE PROJECT' })).toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
