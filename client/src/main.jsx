import './styles/global.css'; // first, so component styles can override it
import './i18n/i18n.js';
import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter, Route, Routes } from 'react-router-dom';
import Layout from './Layout.jsx';
import HomePage from './pages/HomePage.jsx';
import TeamsPage from './pages/TeamsPage.jsx';
import TeamPage from './pages/TeamPage.jsx';
import BadgePage from './pages/BadgePage.jsx';
import NotFoundPage from './pages/NotFoundPage.jsx';
import { ThemeProvider } from './hooks/useTheme.jsx';
import { EventContentProvider } from './hooks/useEventContent.jsx';

// Dev only: the UI kit's style guide (src/ui). Production builds leave it out completely.
const StyleGuidePage = import.meta.env.DEV ? lazy(() => import('./pages/styleguide/StyleGuidePage.jsx')) : null;

// Normal build: real URLs (/teams/rakia). Single-file build: #/teams/rakia (see vite.config.js).
const Router = __HASH_ROUTER__ ? HashRouter : BrowserRouter;

// Routes of the site. Add a page: create it in /pages and add a <Route> here.
createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ThemeProvider>
      <EventContentProvider>
        <Router>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<HomePage />} />
              <Route path="teams" element={<TeamsPage />} />
              <Route path="teams/:teamId" element={<TeamPage />} />
              <Route path="hackers/:personId" element={<BadgePage />} />
              {StyleGuidePage && <Route path="styleguide" element={<Suspense><StyleGuidePage /></Suspense>} />}
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </Router>
      </EventContentProvider>
    </ThemeProvider>
  </React.StrictMode>,
);
