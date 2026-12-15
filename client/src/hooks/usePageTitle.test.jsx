import { act, render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import i18n, { setLanguage } from '../i18n/i18n.js';
import PageHeader from '../ui/PageHeader.jsx';
import { usePageTitle } from './usePageTitle.js';

let go;
function Navigator() {
  go = useNavigate();
  return null;
}
function TeamTitle() {
  usePageTitle('Alpha');
  return <p>team</p>;
}

function renderSite() {
  render(
    <MemoryRouter>
      <Navigator />
      <Routes>
        <Route path="/" element={<PageHeader titleAs="h2" title="How it works" />} />
        <Route path="/teams" element={<PageHeader title="Teams" />} />
        <Route path="/teams/1" element={<TeamTitle />} />
        <Route path="/loading" element={<p>loading</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('usePageTitle', () => {
  beforeEach(() => i18n.changeLanguage('en'));

  it('puts the heading before the site name, and the site title on the front page', () => {
    renderSite();
    expect(document.title).toBe('HackSofia — 48h hackathon');
    act(() => go('/teams'));
    expect(document.title).toBe('Teams · HackSofia');
    act(() => go('/'));
    expect(document.title).toBe('HackSofia — 48h hackathon');
  });

  it("uses a team's name, and goes back to the site title while the next page has none", () => {
    renderSite();
    act(() => go('/teams/1'));
    expect(document.title).toBe('Alpha · HackSofia');
    act(() => go('/loading'));
    expect(document.title).toBe('HackSofia — 48h hackathon');
  });

  it('follows the language switch on the front page, and with a name that does not change', async () => {
    renderSite();
    await act(() => i18n.changeLanguage('bg'));
    expect(document.title).toBe('HackSofia — 48-часов хакатон');
    await act(() => i18n.changeLanguage('en'));
    act(() => go('/teams/1'));
    await act(() => i18n.changeLanguage('bg'));
    expect(document.title).toBe('Alpha · HackSofia');
    act(() => go('/'));
    expect(document.title).toBe(i18n.t('meta.title'));
  });

  it('keeps the title when the language that is already on is picked', () => {
    renderSite();
    act(() => go('/teams'));
    act(() => setLanguage('en'));
    expect(document.title).toBe('Teams · HackSofia');
  });
});
