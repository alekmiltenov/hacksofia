import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { toTeam } from '../api/adapters.js';
import { getTeam } from '../api/hackathonApi.js';
import { doodleMask, encodeDoodle } from '../utils/doodle.js';
import { silhouetteDoodle } from '../utils/figure.js';
import TeamPage from './TeamPage.jsx';

vi.mock('../api/hackathonApi.js', () => ({ getTeam: vi.fn(), requestToJoin: vi.fn() }));
// The leader and member tools need a session; this test is only about the lineup
vi.mock('./team/TeamTools.jsx', () => ({ default: () => null }));

const avatar = encodeDoodle(silhouetteDoodle());

it("stands each member who drew a doodle in the lineup as it, and the others as the plain figure", async () => {
  getTeam.mockResolvedValue(toTeam({
    id: 't1',
    name: 'Night Owls',
    leaderId: 'a',
    members: [{ id: 'a', name: 'Ana Petrova', skills: ['design'], avatar }, { id: 'b', name: 'Boris Kolev', skills: ['backend'], avatar: null }],
  }));
  render(<MemoryRouter initialEntries={['/teams/t1']}><Routes><Route path="/teams/:teamId" element={<TeamPage />} /></Routes></MemoryRouter>);

  const ana = await screen.findByRole('link', { name: /^Ana Petrova/ });
  const boris = screen.getByRole('link', { name: /^Boris Kolev/ });
  expect(ana.querySelector('.lineup__figure')).toHaveClass('lineup__figure--doodle');
  expect(ana.querySelector('.lineup__figure').style.maskImage).toBe(doodleMask(avatar));
  expect(boris.querySelector('.lineup__figure')).not.toHaveClass('lineup__figure--doodle');
  expect(boris.querySelector('.lineup__figure').style.maskImage).toMatch(/^url\("data:image\/svg\+xml,/);
});
