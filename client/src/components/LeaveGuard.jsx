import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';

// While `isBlocking`, asks before the page is left: the browser's own prompt when the tab is closed or reloaded,
// and a dialog when a link to another page of the site is followed. The app uses <BrowserRouter>, which has no
// navigation blocker, so link clicks are caught before the router sees them. The browser's Back button isn't caught.
export default function LeaveGuard({ isBlocking, children }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [destination, setDestination] = useState(null); // where the clicked link leads, while asking

  useEffect(() => {
    if (!isBlocking) return undefined;
    function warnBeforeUnload(event) {
      event.preventDefault();
      event.returnValue = ''; // older browsers only show the prompt with this set
    }
    function askBeforeFollowing(event) {
      const link = event.target.closest?.('a[href]');
      if (!link || !leavesPage(event, link)) return;
      // The router's <Link> doesn't follow a prevented click. The click itself goes on, so the menu still closes.
      event.preventDefault();
      setDestination(`${link.pathname}${link.search}${link.hash}`);
    }
    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('click', askBeforeFollowing, true);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('click', askBeforeFollowing, true);
    };
  }, [isBlocking]);

  function leave() {
    setDestination(null);
    navigate(destination);
  }

  return (
    <ConfirmDialog
      open={destination !== null}
      title={t('leaveGuard.title')}
      confirmLabel={t('leaveGuard.confirm')}
      cancelLabel={t('leaveGuard.cancel')}
      onConfirm={leave}
      onCancel={() => setDestination(null)}
    >
      {children}
    </ConfirmDialog>
  );
}

// A plain click on a link to another page of this site, opened in this tab
function leavesPage(event, link) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  if ((link.target && link.target !== '_self') || link.hasAttribute('download')) return false;
  const url = new URL(link.href);
  const here = window.location;
  // A `#…` link stays on this page
  const isOtherPage = url.pathname !== here.pathname || url.search !== here.search;
  return url.origin === here.origin && isOtherPage;
}
