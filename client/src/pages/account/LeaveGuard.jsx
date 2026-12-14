import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';

// While `isBlocking`, asks before the page is left: the browser's own prompt when the tab is closed or reloaded,
// and a dialog when a link to another page of the site is followed. The app uses <BrowserRouter>, which has no
// navigation blocker, so link clicks are caught before the router sees them. The browser's Back button isn't caught.
export default function LeaveGuard({ isBlocking, children }) {
  const { t } = useTranslation();
  const [link, setLink] = useState(null); // the link that was clicked, while asking
  const isLeavingRef = useRef(false);

  useEffect(() => {
    if (!isBlocking) return undefined;
    function warnBeforeUnload(event) {
      if (isLeavingRef.current) return;
      event.preventDefault();
      event.returnValue = ''; // older browsers only show the prompt with this set
    }
    function askBeforeFollowing(event) {
      const clicked = event.target.closest?.('a[href]');
      if (isLeavingRef.current || !clicked || !leavesPage(event, clicked)) return;
      event.preventDefault();
      event.stopPropagation(); // the router's <Link> handles clicks after this capture listener
      setLink(clicked);
    }
    window.addEventListener('beforeunload', warnBeforeUnload);
    document.addEventListener('click', askBeforeFollowing, true);
    return () => {
      window.removeEventListener('beforeunload', warnBeforeUnload);
      document.removeEventListener('click', askBeforeFollowing, true);
    };
  }, [isBlocking]);

  function leave() {
    isLeavingRef.current = true;
    setLink(null);
    link.click(); // the same link again, now let through, so the router or the browser follows it as usual
  }

  return (
    <ConfirmDialog
      open={link !== null}
      title={t('account.leave.title')}
      confirmLabel={t('account.leave.confirm')}
      cancelLabel={t('account.leave.cancel')}
      onConfirm={leave}
      onCancel={() => setLink(null)}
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
  // `#/…` is a page in the single-file build's HashRouter; other `#…` links stay on this page
  const isOtherPage = url.pathname !== here.pathname || url.search !== here.search || url.hash.startsWith('#/');
  return url.origin === here.origin && url.href !== here.href && isOtherPage;
}
