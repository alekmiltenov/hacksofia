import { useEffect, useState } from 'react';
import { updateMe } from '../../api/hackathonApi.js';
import { useSession } from '../../hooks/useSession.jsx';
import { decodeDoodle } from '../../utils/doodle.js';

const HISTORY_LIMIT = 100;

// The avatar being edited (a `v1.` string, or null for none) with its undo history. The account page keeps it
// above its tabs, so switching tabs keeps both. Until it's saved, it's also kept in this browser's localStorage,
// so a reload or a closed tab doesn't lose it.
export function useAvatarDraft(user) {
  const { refresh } = useSession();
  const storageKey = `hacksofia-avatar-draft-${user.id}`;
  const saved = user.avatar ?? null;
  const [history, setHistory] = useState(() => ({ avatar: readDraft(storageKey) ?? saved, past: [], future: [] }));
  const [isRestored, setIsRestored] = useState(() => history.avatar !== saved);
  const [status, setStatus] = useState('idle'); // idle | saving | error
  const [error, setError] = useState(null);
  const isDirty = history.avatar !== saved;

  useEffect(() => {
    try {
      if (isDirty && history.avatar) localStorage.setItem(storageKey, history.avatar);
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

  // Saves `avatar` (Remove passes null), then makes it the one being edited
  async function save(avatar) {
    setStatus('saving');
    setError(null);
    try {
      await updateMe({ avatar });
      change(avatar);
      await refresh();
      setStatus('idle');
      setIsRestored(false);
      return true;
    } catch (caught) {
      setError(caught);
      setStatus('error');
      return false;
    }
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
    discard: () => {
      setHistory({ avatar: saved, past: [], future: [] });
      setIsRestored(false);
    },
    dismissRestored: () => setIsRestored(false),
  };
}

function readDraft(storageKey) {
  try {
    const draft = localStorage.getItem(storageKey);
    return decodeDoodle(draft) ? draft : undefined;
  } catch {
    return undefined;
  }
}
