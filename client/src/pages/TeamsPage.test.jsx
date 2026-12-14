import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toTeam } from '../api/adapters.js';
import { ApiError } from '../api/client.js';
import { listTeams } from '../api/hackathonApi.js';
import { useSession } from '../hooks/useSession.jsx';
import i18n from '../i18n/i18n.js';
import TeamsPage from './TeamsPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ listTeams: vi.fn() }));
vi.mock('../hooks/useEventContent.jsx', () => ({ useEventContent: () => ({ trackNames: [] }) }));
vi.mock('../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

const member = (id) => ({ id, name: `Person ${id}` });
const full = toTeam({ id: 'full', name: 'Full Table', targetSize: 2, members: [member('a'), member('b')] });
const open = toTeam({ id: 'open', name: 'Open Table', targetSize: 3, members: [member('c')] });

const renderPage = () => render(<MemoryRouter><TeamsPage /></MemoryRouter>);
const viewLink = (name) => screen.queryByRole('link', { name: i18n.t('teamCard.viewTeam', { name }) });

describe('TeamsPage', () => {
  beforeEach(() => {
    listTeams.mockReset();
    useSession.mockReset().mockReturnValue({ user: null, team: null });
  });

  it('offers creating a team only to a signed-in participant without one', async () => {
    listTeams.mockResolvedValue([open]);
    useSession.mockReturnValue({ user: { id: 'u1' }, team: null });
    const { unmount } = renderPage();
    expect(await screen.findByRole('link', { name: i18n.t('teams.create') })).toHaveAttribute('href', '/teams/new');
    unmount();

    useSession.mockReturnValue({ user: { id: 'u1' }, team: open });
    renderPage();
    await screen.findByRole('link', { name: i18n.t('teamCard.viewTeam', { name: 'Open Table' }) });
    expect(screen.queryByRole('link', { name: i18n.t('teams.create') })).not.toBeInTheDocument();
  });

  it('links each card to its team and filters by the pressed chip, by keyboard too', async () => {
    const user = userEvent.setup();
    listTeams.mockResolvedValue([full, open]);
    renderPage();
    expect(await screen.findByRole('link', { name: i18n.t('teamCard.viewTeam', { name: 'Full Table' }) })).toHaveAttribute('href', '/teams/full');

    const filters = within(screen.getByRole('group', { name: i18n.t('teams.filter') }));
    const all = filters.getByRole('button', { name: i18n.t('teams.all') });
    const wanted = filters.getByRole('button', { name: i18n.t('teams.wanted') });
    expect(all).toHaveAttribute('aria-pressed', 'true');
    expect(wanted).toHaveAttribute('aria-pressed', 'false');

    wanted.focus();
    await user.keyboard('{Enter}');
    expect(wanted).toHaveAttribute('aria-pressed', 'true');
    expect(all).toHaveAttribute('aria-pressed', 'false');
    expect(viewLink('Full Table')).not.toBeInTheDocument();
    expect(viewLink('Open Table')).toBeInTheDocument();
  });

  it('shows the loading line until the teams arrive', () => {
    listTeams.mockReturnValue(new Promise(() => {}));
    renderPage();
    expect(screen.getByText(i18n.t('teams.loading'))).toBeInTheDocument();
  });

  it('says when there are no teams', async () => {
    listTeams.mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText(i18n.t('teams.empty'))).toBeInTheDocument();
  });

  it('announces a failed load', async () => {
    listTeams.mockRejectedValue(new ApiError(500, 'internal_error', 'boom'));
    renderPage();
    expect(await screen.findByRole('alert')).toHaveTextContent(i18n.t('teams.loadFailed'));
    expect(screen.getByRole('alert')).toHaveTextContent(i18n.t('errors.internal_error'));
  });
});
