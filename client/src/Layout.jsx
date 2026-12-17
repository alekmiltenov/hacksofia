import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Banner from './components/Banner.jsx';
import Nav from './components/Nav.jsx';
import Footer from './components/Footer.jsx';
import ShownAccount from './components/ShownAccount.jsx';
import ThemePicker from './components/ThemePicker.jsx';
import { setLanguage } from './i18n/i18n.js';
import { useVisitReport } from './hooks/useVisitReport.js';
import { ToastProvider } from './ui/Toast.jsx';
import { scrollBehavior } from './utils/motion.js';

// Frame around every page: navigation, page content, footer, colour picker.
export default function Layout() {
  const { pathname } = useLocation();
  useScrollOnNavigate();
<<<<<<< HEAD
  // /bg is Bulgarian, also when the visitor got there with the back button
  useEffect(() => {
    if (pathname === '/bg') setLanguage('bg');
  }, [pathname]);
=======
  useVisitReport();
>>>>>>> origin/main
  return (
    <ToastProvider>
      <ShownAccount />
      <Banner />
      <Nav />
      <main>
        <Outlet />
      </main>
      <Footer />
      <ThemePicker />
    </ToastProvider>
  );
}

// New page → start at the top. Link to "/#register" → scroll to that section and focus it (if it can take focus), so the
// next Tab goes on from there, not from the link that was followed.
function useScrollOnNavigate() {
  const { pathname, hash, key } = useLocation();
  const previousPath = useRef(pathname);
  useEffect(() => {
    const from = previousPath.current;
    previousPath.current = pathname;
    // / and /bg are one page in two languages: switching between them keeps the place
    if (from !== pathname && ['/', '/bg'].includes(from) && ['/', '/bg'].includes(pathname)) return undefined;
    if (!hash) {
      window.scrollTo(0, 0);
      return undefined;
    }
    const target = document.getElementById(hash.slice(1));
    if (!target) return undefined;
    target.focus({ preventScroll: true });

    // Content above the section (banner, team tables) changes height while the page loads, so aim again on each change.
    // The observer also fires once right away: that is the first scroll.
    const observer = new ResizeObserver(() => target.scrollIntoView({ behavior: scrollBehavior() }));
    observer.observe(document.body);

    // Never fight the visitor: stop at their first input, or once the page has had time to settle.
    const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    const stop = () => {
      observer.disconnect();
      inputs.forEach((name) => window.removeEventListener(name, stop));
    };
    inputs.forEach((name) => window.addEventListener(name, stop, { passive: true }));
    const timer = setTimeout(stop, 5000);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [pathname, hash, hash && key]); // every click on a link to a section has a new key, so the second one scrolls again
}
