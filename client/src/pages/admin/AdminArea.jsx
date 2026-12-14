import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useSession } from '../../hooks/useSession.jsx';
import Badge from '../../ui/Badge.jsx';
import Button from '../../ui/Button.jsx';
import NotFoundPage from '../NotFoundPage.jsx';
import AdminAdminsPage from './AdminAdminsPage.jsx';
import AdminDashboard from './AdminDashboard.jsx';
import AdminJudgesPage from './AdminJudgesPage.jsx';
import AdminLogPage from './AdminLogPage.jsx';
import AdminMentorsPage from './AdminMentorsPage.jsx';
import AdminParticipantsPage from './AdminParticipantsPage.jsx';
import AdminResultsPage from './AdminResultsPage.jsx';
import AdminSettingsPage from './AdminSettingsPage.jsx';
import AdminSponsorsPage from './AdminSponsorsPage.jsx';
import AdminTeamsPage from './AdminTeamsPage.jsx';
import AdminTracksPage from './AdminTracksPage.jsx';
import './Admin.css';

// The admin sections, in menu order. One without `to` isn't built yet and shows as "soon":
// its issue adds the page, a <Route> below and a `to` here.
const SECTIONS = [
  { key: 'dashboard', to: '/admin', end: true },
  { key: 'settings', to: '/admin/settings' },
  { key: 'participants', to: '/admin/participants' },
  { key: 'teams', to: '/admin/teams' },
  { key: 'tracks', to: '/admin/tracks' },
  { key: 'mentors', to: '/admin/mentors' },
  { key: 'judges', to: '/admin/judges' },
  { key: 'sponsors', to: '/admin/sponsors' },
  { key: 'results', to: '/admin/results' },
  { key: 'log', to: '/admin/log' },
  { key: 'admins', to: '/admin/admins', isMasterOnly: true },
];

// Loaded only once AdminGuard lets an admin in (lazy import in main.jsx).
export default function AdminArea() {
  const { user } = useSession();
  const isMaster = user.role === 'master_admin';

  return (
    <div className="container section admin">
      <AdminMenu sections={SECTIONS.filter((section) => isMaster || !section.isMasterOnly)} />
      <div className="admin__page">
        <Routes>
          <Route index element={<AdminDashboard />} />
          <Route path="settings" element={<AdminSettingsPage />} />
          <Route path="participants" element={<AdminParticipantsPage />} />
          <Route path="teams" element={<AdminTeamsPage />} />
          <Route path="tracks" element={<AdminTracksPage />} />
          <Route path="mentors" element={<AdminMentorsPage />} />
          <Route path="judges" element={<AdminJudgesPage />} />
          <Route path="sponsors" element={<AdminSponsorsPage />} />
          <Route path="results" element={<AdminResultsPage />} />
          <Route path="log" element={<AdminLogPage />} />
          {isMaster && <Route path="admins" element={<AdminAdminsPage />} />}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </div>
    </div>
  );
}

// A sidebar on desktop; on phones the list folds behind a MENU button.
function AdminMenu({ sections }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const [openedOn, setOpenedOn] = useState(null); // closes by itself on the next page
  const isOpen = openedOn === pathname;
  const current = sections.find((section) => section.to === pathname.replace(/\/$/, ''));

  return (
    <nav className={`admin__menu${isOpen ? ' admin__menu--open' : ''}`} aria-label={t('admin.menuLabel')}>
      <Button
        variant="outline"
        size="s"
        className="admin__menu-toggle"
        aria-expanded={isOpen}
        aria-controls="admin-sections"
        onClick={() => setOpenedOn(isOpen ? null : pathname)}
      >
        {t('admin.menu')}{current && ` · ${t(`admin.sections.${current.key}`)}`}
      </Button>
      <ul id="admin-sections" className="admin__sections">
        {sections.map((section) => (
          <li key={section.key}>
            {section.to ? (
              <NavLink to={section.to} end={section.end} className="admin__section">
                {t(`admin.sections.${section.key}`)}
              </NavLink>
            ) : (
              <span className="admin__section admin__section--soon" aria-disabled="true">
                {t(`admin.sections.${section.key}`)}
                <Badge tone="outline">{t('admin.soon')}</Badge>
              </span>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
