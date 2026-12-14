import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getEventSettings } from '../../api/hackathonApi.js';
import { listMentors, pickMentor } from '../../api/teamApi.js';
import { useApi } from '../../hooks/useApi.js';
import { errorMessage, formatDate, localized } from '../../i18n/format.js';
import Alert from '../../ui/Alert.jsx';
import Button from '../../ui/Button.jsx';
import ConfirmDialog from '../../ui/ConfirmDialog.jsx';
import EmptyState from '../../ui/EmptyState.jsx';
import ErrorState from '../../ui/ErrorState.jsx';
import Spinner from '../../ui/Spinner.jsx';
import { useToast } from '../../ui/Toast.jsx';

// The team's mentor (AGENTS.md §8). Once selection opens, the leader picks one with a free spot, first come first
// served. The pick can't be changed: only organizers can. Every member sees the chosen mentor.
export default function Mentor({ team, isLeader, onPicked }) {
  const { t } = useTranslation();
  const [error, setError] = useState(null); // kept here: after mentor_already_chosen the picker gives way to the mentor

  return (
    <div className="team-tools__stack">
      {error && <Alert tone="error">{errorMessage(error.code)}</Alert>}
      {team.mentor && (
        <>
          <ul className="team-tools__list"><MentorLine mentor={team.mentor} /></ul>
          <p className="team-tools__text">{t('teamTools.mentor.fixed')}</p>
        </>
      )}
      {!team.mentor && !isLeader && <p className="team-tools__text">{t('teamTools.mentor.leaderPicks')}</p>}
      {!team.mentor && isLeader && <MentorPicker teamId={team.id} onPicked={onPicked} onError={setError} />}
    </div>
  );
}

function MentorPicker({ teamId, onPicked, onError }) {
  const { t } = useTranslation();
  const showToast = useToast();
  const [version, setVersion] = useState(0); // bumped to load the list again
  const { data, error } = useApi(async () => {
    const [mentors, settings] = await Promise.all([listMentors(), getEventSettings()]);
    return { mentors, opensAt: settings.mentorSelectionOpensAt };
  }, [version]);
  const [chosen, setChosen] = useState(null); // the mentor in the confirm dialog
  const [isPicking, setIsPicking] = useState(false);

  async function pick() {
    setIsPicking(true);
    onError(null);
    try {
      await pickMentor(teamId, chosen.id);
      showToast(t('teamTools.mentor.picked', { name: chosen.name }), { tone: 'success' });
    } catch (caught) {
      onError(caught);
      setVersion((v) => v + 1); // the free spots or the opening date may have changed
    } finally {
      setIsPicking(false);
      setChosen(null);
    }
    await onPicked(); // also after an error: another member's view or the team may be out of date
  }

  if (error) return <ErrorState title={t('teamTools.loadFailed')} onRetry={() => setVersion((v) => v + 1)} retryLabel={t('teamTools.retry')}>{errorMessage(error.code)}</ErrorState>;
  if (!data) return <Spinner label={t('teamTools.loading')} />;
  // No opening date means selection is closed
  const isOpen = Boolean(data.opensAt) && new Date(data.opensAt) <= new Date();
  return (
    <>
      {!isOpen && (
        <Alert tone="info">
          {data.opensAt ? t('teamTools.mentor.opensOn', { date: formatDate(data.opensAt, { dateStyle: 'long', timeStyle: 'short' }) }) : t('teamTools.mentor.notOpen')}
        </Alert>
      )}
      {data.mentors.length === 0 ? (
        <EmptyState title={t('teamTools.mentor.none')} />
      ) : (
        <ul className="team-tools__list">
          {data.mentors.map((mentor) => (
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
        onCancel={() => setChosen(null)}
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
