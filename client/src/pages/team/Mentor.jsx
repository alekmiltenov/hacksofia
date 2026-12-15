import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getEventSettings } from '../../api/hackathonApi.js';
import { listMentors, pickMentor } from '../../api/teamApi.js';
import { errorMessage, formatDate, localized } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';
import { useTeamAction } from './useTeamAction.js';

// Browsers can't wait longer than this (about 24.8 days); nobody keeps the page open that long
const MAX_TIMER_MS = 2 ** 31 - 1;

// The team's mentor (AGENTS.md §8). Once selection opens, the leader picks one with a free spot, first come first
// served. The pick can't be changed: only organizers can. Every member sees the chosen mentor.
export default function Mentor({ teamId, mentor, isLeader, onPicked }) {
  const { t } = useTranslation();
  const [error, setError] = useState(null); // kept here: after mentor_already_chosen the picker gives way to the mentor
  const [attempts, setAttempts] = useState(0); // picks that have finished, with the team and the list loaded again
  const resultRef = useRef(null);

  // The dialog gives focus back to its opener, but a pick can take the opener away (the picker gives way to the mentor,
  // or the mentor left the list or filled up). Then keep focus here, where the outcome is, rather than on the page body
  // or on the whole team tools, which take focus when the team reloads first.
  useEffect(() => {
    if (attempts > 0 && document.activeElement.contains(resultRef.current)) resultRef.current.focus();
  }, [attempts]);

  return (
    <div ref={resultRef} tabIndex={-1} className="team-tools__stack">
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      {mentor && (
        <>
          <ul className="team-tools__list"><MentorLine mentor={mentor} /></ul>
          <p className="team-tools__text">{t('teamTools.mentor.fixed')}</p>
        </>
      )}
      {!mentor && !isLeader && <p className="team-tools__text">{t('teamTools.mentor.leaderPicks')}</p>}
      {!mentor && isLeader && (
        <MentorPicker teamId={teamId} onPicked={onPicked} onError={setError} onSettled={() => setAttempts((n) => n + 1)} />
      )}
    </div>
  );
}

function MentorPicker({ teamId, onPicked, onError, onSettled }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const { send } = useTeamAction(onPicked);
  const [options, setOptions] = useState(null); // { mentors, opensAt } once loaded
  const [loadError, setLoadError] = useState(null);
  const [chosen, setChosen] = useState(null); // the mentor in the confirm dialog
  const [isPicking, setIsPicking] = useState(false);
  const isOpen = useHasOpened(options?.opensAt);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const [mentors, settings] = await Promise.all([listMentors(), getEventSettings()]);
      setOptions({ mentors, opensAt: settings.mentorSelectionOpensAt });
    } catch (caught) {
      setLoadError(caught);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function pick() {
    setIsPicking(true);
    onError(null);
    try {
      await send(() => pickMentor(teamId, chosen.id));
      showToast(t('teamTools.mentor.picked', { name: chosen.name }), { tone: 'success' });
    } catch (caught) {
      // A toast for a switched account: the alert goes away with the tools when the new one isn't in this team
      if (caught.code === 'account_changed') showToast(errorMessage(caught.code), { tone: 'error' });
      else onError(caught);
    }
    // The dialog stays busy until the team and the list are loaded again, so no second pick goes out against old
    // spots, an old opening date, or after this pick landed (then the picker gives way to the mentor)
    await Promise.all([onPicked(), load()]);
    setIsPicking(false);
    setChosen(null);
    onSettled();
  }

  if (loadError) return <ErrorState title={t('teamTools.loadFailed')} onRetry={load} retryLabel={t('teamTools.retry')}>{errorMessage(loadError.code)}</ErrorState>;
  if (!options) return <Spinner label={t('teamTools.loading')} />;
  return (
    <>
      {!isOpen && (
        <Alert tone="info">
          {options.opensAt ? t('teamTools.mentor.opensOn', { date: formatDate(options.opensAt, { dateStyle: 'long', timeStyle: 'short' }) }) : t('teamTools.mentor.notOpen')}
        </Alert>
      )}
      {options.mentors.length === 0 ? (
        <EmptyState title={t('teamTools.mentor.none')} />
      ) : (
        <ul className="team-tools__list">
          {options.mentors.map((mentor) => (
            <MentorLine key={mentor.id} mentor={mentor} spots={t('teamTools.mentor.spots', { count: mentor.freeSpots })}>
              <Button size="s" disabled={!isOpen || mentor.freeSpots === 0} aria-label={t('teamTools.mentor.pickFor', { name: mentor.name })} onClick={() => setChosen(mentor)}>
                {t('teamTools.mentor.pick')}
              </Button>
            </MentorLine>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={chosen !== null}
        title={chosen && t('teamTools.mentor.confirmTitle', { name: chosen.name })}
        confirmLabel={t('teamTools.mentor.pick')}
        cancelLabel={t('teamTools.cancel')}
        onConfirm={pick}
        onCancel={() => !isPicking && setChosen(null)}
        loading={isPicking}
      >
        <p>{t('teamTools.mentor.confirmText')}</p>
      </ConfirmDialog>
    </>
  );
}

// One mentor: name and company, expertise, contact (and free spots in the picker), with the actions as children
function MentorLine({ mentor, spots, children }) {
  const details = [localized(mentor, 'expertise'), mentor.contact, spots].filter(Boolean).join(' · ');
  return (
    <li className="team-tools__person">
      <span className="team-tools__who">
        <b>{mentor.company ? `${mentor.name}, ${mentor.company}` : mentor.name}</b>
        {details && <small>{details}</small>}
      </span>
      {children && <span className="team-tools__actions">{children}</span>}
    </li>
  );
}

// Whether selection has opened. A leader may wait on the page for the moment it opens (first come, first served),
// so this renders again at the opening time. The server checks the time anyway.
function useHasOpened(opensAt) {
  const [checkedAt, setCheckedAt] = useState(0); // set by the timer, to check again
  const opensAtMs = opensAt ? new Date(opensAt).getTime() : null;
  const hasOpened = opensAtMs !== null && opensAtMs <= Date.now();

  useEffect(() => {
    const wait = opensAtMs - Date.now();
    if (opensAtMs === null || hasOpened || wait > MAX_TIMER_MS) return undefined;
    const timer = setTimeout(() => setCheckedAt(Date.now()), wait);
    return () => clearTimeout(timer);
  }, [opensAtMs, hasOpened, checkedAt]);

  return hasOpened;
}
