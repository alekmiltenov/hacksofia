import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Banner from './components/Banner.jsx';
import Nav from './components/Nav.jsx';
import Footer from './components/Footer.jsx';
import ThemePicker from './components/ThemePicker.jsx';

// Frame around every page: navigation, page content, footer, colour picker.
export default function Layout() {
  useScrollOnNavigate();
  return (
    <>
      <Banner />
      <Nav />
      <main>
        <Outlet />
      </main>
      <Footer />
      <ThemePicker />
    </>
  );
}

// New page → start at the top. Link to "/#register" → scroll to that section.
function useScrollOnNavigate() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!hash) {
      window.scrollTo(0, 0);
      return;
    }
    // wait a frame so the target section exists after navigation
    requestAnimationFrame(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }));
  }, [pathname, hash]);
}
