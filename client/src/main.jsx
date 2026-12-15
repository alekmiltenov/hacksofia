import './styles/global.css'; // first, so component styles can override it
import './i18n/i18n.js';
import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import Layout from './Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import CreateTeamPage from './pages/CreateTeamPage.jsx';
import JoinPage from './pages/JoinPage.jsx';
import MentorsPage from './pages/MentorsPage.jsx';
import BadgePage from './pages/BadgePage.jsx';
import LeaderboardPage from './pages/LeaderboardPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import SignInConfirmPage from './pages/SignInConfirmPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import AdminGuard from './pages/admin/AdminGuard.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';
import { EventContentProvider } from './hooks/useEventContent.jsx';
import { SessionProvider } from './hooks/useSession.jsx';
import { reloadForNewBuild } from './utils/reloadForNewBuild.js';

// Dev only: the UI kit's style guide (src/ui). Production builds leave it out completely.
const StyleGuidePage = import.meta.env.DEV ? lazy(() => import('./pages/styleguide/StyleGuidePage.jsx')) : null;
// The admin area is its own chunk, downloaded only after AdminGuard lets an admin in.
const AdminArea = lazy(() => import('./pages/admin/AdminArea.jsx'));

// Normal build: real URLs (/teams/rakia). Single-file build: #/teams/rakia (see vite.config.js).
const Router = __HASH_ROUTER__ ? HashRouter : BrowserRouter;

// Vite's event for a separately loaded part (a lazy import) that fails to load.
window.addEventListener('vite:preloadError', reloadForNewBuild);

// Routes of the site. Add a page: create it in /pages and add a <Route> here.
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <EventContentProvider>
        <SessionProvider>
          <Router>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<HomePage />} />
                <Route path="teams" element={<TeamsPage />} />
                <Route path="teams/new" element={<CreateTeamPage />} />
                <Route path="teams/:teamId" element={<TeamPage />} />
                <Route path="join/:token" element={<JoinPage />} />
                <Route path="mentors" element={<MentorsPage />} />
                <Route path="hackers/:personId" element={<BadgePage />} />
                <Route path="leaderboard" element={<LeaderboardPage />} />
                <Route path="sign-in/confirm" element={<SignInConfirmPage />} />
                <Route path="account" element={<AccountPage />} />
                <Route path="admin/*" element={<AdminGuard><AdminArea /></AdminGuard>} />
                {StyleGuidePage && <Route path="styleguide" element={<Suspense><StyleGuidePage /></Suspense>} />}
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Router>
        </SessionProvider>
      </EventContentProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
