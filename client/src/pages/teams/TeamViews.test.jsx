import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { toPerson } from '../../api/adapters.js';
import { ApiError } from '../../api/client.js';
import { listPeopleLookingForTeam } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import i18n from '../../i18n/i18n.js';
import TeamViews from './TeamViews.jsx';

vi.mock('../../api/hackathonApi.js', () => ({ listPeopleLookingForTeam: vi.fn() }));
vi.mock('../../hooks/useSession.jsx', () => ({ useSession: vi.fn() }));

const ana = toPerson({ id: 'ana', name: 'Ana Petrova', school: 'First Language School', grade: '10', skills: ['frontend', 'design'], github: 'ana-p', bio: 'I draw.', lookingForTeam: true });
const boris = toPerson({ id: 'boris', name: 'Boris Kolev', school: 'Sofia University', grade: 'uni2', skills: ['backend'], github: null, bio: null, lookingForTeam: true });

function Location() {
  return <output data-testid="location">{useLocation().search}</output>;
}

const renderViews = (url = '/teams?view=people') => render(
  <MemoryRouter initialEntries={[url]}>
    <TeamViews>teams grid</TeamViews>
    <Location />
  </MemoryRouter>,
);
const cardNames = () => screen.queryAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
const tab = (name) => screen.getByRole('tab', { name });

describe('TeamViews', () => {
  beforeEach(() => {
    listPeopleLookingForTeam.mockReset().mockResolvedValue([ana, boris]);
    useSession.mockReset().mockReturnValue({ user: null });
  });

  it('keeps the chosen view in the URL and counts the people in the tab before it is opened', async () => {
    const user = userEvent.setup();
    renderViews('/teams');
    expect(screen.getByText('teams grid')).toBeInTheDocument();

    await user.click(await screen.findByRole('tab', { name: i18n.t('people.tabCount', { count: 2 }) }));
    expect(screen.getByTestId('location')).toHaveTextContent('?view=people');
    expect(cardNames()).toEqual(['Ana Petrova', 'Boris Kolev']);

    await user.click(tab(i18n.t('people.teamsTab')));
    expect(screen.getByTestId('location')).toBeEmptyDOMElement();
  });

  it('shows the public profile with links to the badge and to GitHub', async () => {
    renderViews();
    const card = (await screen.findByRole('link', { name: 'Ana Petrova' })).closest('li');
    expect(within(card).getByRole('link', { name: 'Ana Petrova' })).toHaveAttribute('href', '/hackers/ana');
    expect(within(card).getByRole('link', { name: 'GitHub: @ana-p' })).toHaveAttribute('href', 'https://github.com/ana-p');
    expect(card).toHaveTextContent(`First Language School · ${i18n.t('grades.school', { grade: '10' })}`);
    expect(card).toHaveTextContent(i18n.t('skills.design'));
    expect(card).toHaveTextContent('I draw.');
    expect(screen.getByRole('link', { name: 'Boris Kolev' }).closest('li')).toHaveTextContent(i18n.t('grades.university', { year: '2' }));
  });

  it('filters by skill and searches by name or school', async () => {
    const user = userEvent.setup();
    renderViews();
    const search = await screen.findByRole('searchbox', { name: i18n.t('people.search') });
    const skill = screen.getByRole('combobox', { name: i18n.t('people.skill') });

    await user.selectOptions(skill, 'backend');
    expect(cardNames()).toEqual(['Boris Kolev']);
    await user.selectOptions(skill, '');

    await user.type(search, ' language SCHOOL ');
    expect(cardNames()).toEqual(['Ana Petrova']);
    await user.clear(search);
    await user.type(search, 'kolev');
    expect(cardNames()).toEqual(['Boris Kolev']);

    await user.selectOptions(skill, 'design');
    expect(cardNames()).toEqual([]);
    expect(screen.getByText(i18n.t('people.noMatchesTitle'))).toBeInTheDocument();
  });

  it('marks only the signed-in person’s own card', async () => {
    useSession.mockReturnValue({ user: { id: 'boris' } });
    renderViews();
    const own = (await screen.findByRole('link', { name: 'Boris Kolev' })).closest('li');
    expect(own).toHaveTextContent(i18n.t('people.you'));
    expect(screen.getAllByText(i18n.t('people.you'))).toHaveLength(1);
  });

  it('says when nobody is looking for a team', async () => {
    listPeopleLookingForTeam.mockResolvedValue([]);
    renderViews();
    expect(await screen.findByText(i18n.t('people.emptyTitle'))).toBeInTheDocument();
    expect(tab(i18n.t('people.tabCount', { count: 0 }))).toBeInTheDocument();
  });

  it('shows the loading line until the people arrive', () => {
    listPeopleLookingForTeam.mockReturnValue(new Promise(() => {}));
    renderViews();
    expect(screen.getByText(i18n.t('people.loading'))).toHaveAttribute('role', 'status');
  });

  it('announces a failed load and loads again on retry', async () => {
    const user = userEvent.setup();
    listPeopleLookingForTeam.mockRejectedValueOnce(new ApiError(500, 'internal_error', 'boom'));
    renderViews();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(i18n.t('people.loadFailed'));
    expect(alert).toHaveTextContent(i18n.t('errors.internal_error'));
    expect(tab(i18n.t('people.tab'))).toBeInTheDocument();

    await user.click(within(alert).getByRole('button', { name: i18n.t('common.retry') }));
    expect(await screen.findByRole('link', { name: 'Ana Petrova' })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
