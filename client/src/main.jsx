import './styles/global.css'; // first, so component styles can override it
import './i18n/i18n.js';
import './utils/focusClickedButtons.js';
import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import Layout from './Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import CreateTeamPage from './pages/CreateTeamPage.jsx';
import JoinPage from './pages/JoinPage.jsx';
import MentorsPage from './pages/MentorsPage.jsx';
import BadgePage from './pages/BadgePage.jsx';
import LeaderboardPage from './pages/LeaderboardPage.jsx';
import LegalPage from './pages/LegalPage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import SignInConfirmPage from './pages/SignInConfirmPage.jsx';
import AccountPage from './pages/AccountPage.jsx';
import AdminGuard from './pages/admin/AdminGuard.jsx';
import AdminLoadError from './pages/admin/AdminLoadError.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';
import { EventContentProvider } from './hooks/useEventContent.jsx';
import { SessionProvider } from './hooks/useSession.jsx';

// Dev only: the UI kit's style guide (src/ui). Production builds leave it out completely.
const StyleGuidePage = import.meta.env.DEV ? lazy(() => import('./pages/styleguide/StyleGuidePage.jsx')) : null;
// The admin area is its own chunk, downloaded only after AdminGuard lets an admin in.
const AdminArea = lazy(() => import('./pages/admin/AdminArea.jsx').catch(() => ({ default: AdminLoadError })));

// Routes of the site. Add a page: create it in /pages and add a <Route> here.
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <EventContentProvider>
          <SessionProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<Layout />}>
                  <Route path="bg?" element={<HomePage />} />
                  <Route path="teams" element={<TeamsPage />} />
                  <Route path="teams/new" element={<CreateTeamPage />} />
                  <Route path="teams/:teamId" element={<TeamPage />} />
                  <Route path="join/:token" element={<JoinPage />} />
                  <Route path="mentors" element={<MentorsPage />} />
                  <Route path="hackers/:personId" element={<BadgePage />} />
                  <Route path="leaderboard" element={<LeaderboardPage />} />
                  <Route path="privacy" element={<LegalPage kind="privacy" />} />
                  <Route path="rules" element={<LegalPage kind="rules" />} />
                  <Route path="sign-in/confirm" element={<SignInConfirmPage />} />
                  <Route path="account" element={<AccountPage />} />
                  <Route path="admin/*" element={<AdminGuard><AdminArea /></AdminGuard>} />
                  {StyleGuidePage && <Route path="styleguide" element={<Suspense><StyleGuidePage /></Suspense>} />}
                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
            </BrowserRouter>
          </SessionProvider>
        </EventContentProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
