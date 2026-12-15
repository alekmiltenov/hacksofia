import { readFileSync } from 'node:fs';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { toPerson, toTeam } from '../api/adapters.js';
import { getPerson, listTeams } from '../api/hackathonApi.js';
import Avatar from '../components/Avatar.jsx';
import { doodleMask, encodeDoodle } from '../utils/doodle.js';
import { BUST_BOX, HEAD_BOX, silhouetteDoodle } from '../utils/figure.js';
import BadgePage from './BadgePage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getPerson: vi.fn(), listTeams: vi.fn() }));

// Vitest doesn't apply imported stylesheets, so add the two that meet on a teammate card, in page order.
it("keeps the teammate avatar's own centring", () => {
  const style = document.head.appendChild(document.createElement('style'));
  style.textContent = ['src/components/Avatar.css', 'src/pages/BadgePage.css'].map((path) => readFileSync(path, 'utf8')).join('\n');
  const { container } = render(
    <div className="badge-page__mate">
      <Avatar name="Georgi Dimitrov" />
      <span>Georgi Dimitrov</span>
    </div>,
  );
  const [avatar, text] = container.querySelectorAll('span');

  expect(getComputedStyle(avatar).display).toBe('grid'); // inline-grid, blockified inside the flex card
  expect(getComputedStyle(text).flexDirection).toBe('column');
});

it("puts the person's doodle in the badge photo and on their teammates, keeping their initials for screen readers", async () => {
  const avatar = encodeDoodle(silhouetteDoodle());
  const ana = { id: 'a', name: 'Ana Petrova', skills: ['design'], avatar, lookingForTeam: false };
  const boris = { id: 'b', name: 'Boris Kolev', skills: ['backend'], avatar, lookingForTeam: false };
  getPerson.mockResolvedValue(toPerson(ana));
  listTeams.mockResolvedValue([toTeam({ id: 't1', name: 'Night Owls', leaderId: 'a', members: [ana, boris], project: {} })]);
  const { container } = render(<MemoryRouter initialEntries={['/hackers/a']}><Routes><Route path="/hackers/:personId" element={<BadgePage />} /></Routes></MemoryRouter>);

  await screen.findByRole('heading', { name: 'Ana Petrova' });
  await waitFor(() => expect(document.title).toBe('Ana Petrova · HackSofia'));
  const photo = container.querySelector('.badge__photo');
  expect(photo.querySelector('.badge__doodle').style.maskImage).toBe(doodleMask(avatar, BUST_BOX));
  expect(photo.querySelector('.visually-hidden')).toHaveTextContent('AP');
  const mate = screen.getByRole('link', { name: /Boris Kolev/ });
  expect(mate.querySelector('.avatar__doodle').style.maskImage).toBe(doodleMask(avatar, HEAD_BOX));
});

it('keeps the halftone initials in the badge photo without a doodle', async () => {
  getPerson.mockResolvedValue(toPerson({ id: 'c', name: 'Vera Ivanova', skills: [], avatar: null, lookingForTeam: true }));
  const { container } = render(<MemoryRouter initialEntries={['/hackers/c']}><Routes><Route path="/hackers/:personId" element={<BadgePage />} /></Routes></MemoryRouter>);

  await screen.findByRole('heading', { name: 'Vera Ivanova' });
  expect(container.querySelector('.badge__photo')).toHaveTextContent('VI');
  expect(container.querySelector('.badge__doodle')).toBeNull();
});

// An organizer who is in no team isn't looking for one (GET /api/people/:id)
it.each([
  ['offers a team to someone who is looking for one', true, 4],
  ['says nothing about teams for someone who isn’t', false, 0],
])('%s', async (_, lookingForTeam, count) => {
  getPerson.mockResolvedValue(toPerson({ id: 'c', name: 'Vera Ivanova', skills: [], avatar: null, lookingForTeam }));
  listTeams.mockResolvedValue([]);
  render(<MemoryRouter initialEntries={['/hackers/c']}><Routes><Route path="/hackers/:personId" element={<BadgePage />} /></Routes></MemoryRouter>);

  await screen.findByRole('heading', { name: 'Vera Ivanova' });
  expect(screen.queryAllByText(/TEAM/)).toHaveLength(count); // TEAM, NO TEAM YET, LOOKING FOR A TEAM, FIND A TEAM →
});

it('loads the badge again on TRY AGAIN', async () => {
  getPerson.mockReset().mockRejectedValueOnce(new TypeError('offline')).mockResolvedValue(toPerson({ id: 'c', name: 'Vera Ivanova', skills: [], avatar: null, lookingForTeam: true }));
  render(<MemoryRouter initialEntries={['/hackers/c']}><Routes><Route path="/hackers/:personId" element={<BadgePage />} /></Routes></MemoryRouter>);

  await userEvent.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'TRY AGAIN' }));

  expect(await screen.findByRole('heading', { name: 'Vera Ivanova' })).toBeInTheDocument();
  expect(getPerson).toHaveBeenCalledTimes(2);
});
