import { useEffect, useState } from 'react';
import { updateMe } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { errorMessage } from '../../i18n/format.js';
import { useToast } from '../../ui/Toast.jsx';
import { decodeDoodle } from '../../utils/doodle.js';

const HISTORY_LIMIT = 100;
const NO_AVATAR = 'none'; // the draft when the unsaved change is "no avatar"

// The avatar being edited (a `v1.` string, or null for none) with its undo history. The account page keeps it
// above its tabs, so switching tabs keeps both. Until it's saved, it's also kept in this browser's localStorage,
// so a reload or a closed tab doesn't lose it.
export function useAvatarDraft(user) {
  const { refresh, checkSignedInAs } = useSession();
  const showToast = useToast();
  const storageKey = draftKey(user.id);
  const sessionAvatar = user.avatar ?? null;
  const [sessionSeen, setSessionSeen] = useState(sessionAvatar);
  const [saved, setSaved] = useState(sessionAvatar); // what the server has, as far as this page knows
  const [history, setHistory] = useState(() => {
    const draft = readDraft(storageKey);
    return { avatar: draft === undefined ? saved : draft, past: [], future: [] };
  });
  const [isRestored, setIsRestored] = useState(() => history.avatar !== saved);
  const [status, setStatus] = useState('idle'); // idle | saving | error
  const [error, setError] = useState(null);
  const isDirty = history.avatar !== saved;

  // Saved from another device or cleared by an admin: take it, unless there are unsaved changes to keep
  if (sessionAvatar !== sessionSeen) {
    setSessionSeen(sessionAvatar);
    if (sessionAvatar !== saved) {
      setSaved(sessionAvatar);
      if (!isDirty) setHistory({ avatar: sessionAvatar, past: [], future: [] });
    }
  }

  useEffect(() => {
    try {
      if (isDirty) localStorage.setItem(storageKey, history.avatar ?? NO_AVATAR);
      else localStorage.removeItem(storageKey);
    } catch {
      /* storage blocked: the draft just won't survive a reload */
    }
  }, [storageKey, isDirty, history.avatar]);

  function change(avatar) {
    setHistory((current) =>
      avatar === current.avatar ? current : { avatar, past: [...current.past, current.avatar].slice(-HISTORY_LIMIT), future: [] },
    );
  }

  // Saves `avatar` (Remove passes null). Drawing goes on during the request, so anything drawn meanwhile stays
  // as an unsaved change on top of what was saved.
  async function save(avatar) {
    setStatus('saving');
    setError(null);
    try {
      await checkSignedInAs(user.id); // another tab may have switched accounts
      const me = await updateMe({ avatar });
      setSaved(me.user.avatar ?? null);
      if (avatar === null) change(null);
      setStatus('idle');
      setIsRestored(false);
    } catch (caught) {
      // The page now shows the other account, so an error shown here would be lost
      if (caught.code === 'account_changed') showToast(errorMessage(caught.code), { tone: 'error' });
      setError(caught);
      setStatus('error');
      return false;
    }
    await refresh(); // for the rest of the site; this page already knows what was saved
    return true;
  }

  return {
    avatar: history.avatar,
    saved,
    isDirty,
    isRestored,
    status,
    error,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    change,
    save,
    undo: () =>
      setHistory(({ avatar, past, future }) =>
        past.length ? { avatar: past.at(-1), past: past.slice(0, -1), future: [avatar, ...future] } : { avatar, past, future },
      ),
    redo: () =>
      setHistory(({ avatar, past, future }) =>
        future.length ? { avatar: future[0], past: [...past, avatar], future: future.slice(1) } : { avatar, past, future },
      ),
    // One undo step, so Undo brings the changes back
    discard: () => {
      change(saved);
      setIsRestored(false);
    },
    dismissRestored: () => setIsRestored(false),
  };
}

/** Forgets the unsaved drawing kept in this browser, when the account is deleted. */
export function removeAvatarDraft(userId) {
  try {
    localStorage.removeItem(draftKey(userId));
  } catch {
    /* storage blocked: nothing was kept */
  }
}

function draftKey(userId) {
  return `hacksofia-avatar-draft-${userId}`;
}

// The kept draft (null for "no avatar"), or undefined when there's none
function readDraft(storageKey) {
  try {
    const draft = localStorage.getItem(storageKey);
    if (draft === NO_AVATAR) return null;
    return decodeDoodle(draft) ? draft : undefined;
  } catch {
    return undefined;
  }
}
