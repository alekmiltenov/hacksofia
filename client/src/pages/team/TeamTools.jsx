import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useSession } from '../../hooks/useSession.jsx';
import Section from '../../ui/Section.jsx';
import DeleteTeam from './DeleteTeam.jsx';
import InviteLink from './InviteLink.jsx';
import Invitations from './Invitations.jsx';
import JoinRequests from './JoinRequests.jsx';
import LeaveTeam from './LeaveTeam.jsx';
import Members from './Members.jsx';
import Mentor from './Mentor.jsx';
import ProjectForm from './ProjectForm.jsx';
import TeamSettings from './TeamSettings.jsx';
import './TeamTools.css';

// What a team's own people can do on its page (AGENTS.md §7, §8): members edit the project, see the mentor and leave;
// the leader also edits the team, manages members, invites people, picks the mentor and can delete the team.
// Hiding them is only for clarity: the backend checks every call.
export default function TeamTools({ team, onChange }) {
  const { t } = useTranslation();
  const { user, team: myTeam, refresh } = useSession();
  const rootRef = useRef(null);
  const isReloading = useRef(false);

  // A reload can remove the focused control (a removed member's row, the leader tools after a hand-over). Keep focus
  // in the tools instead of letting it fall to the page's start.
  useEffect(() => {
    if (isReloading.current && document.activeElement === document.body) rootRef.current?.focus();
    isReloading.current = false;
  }, [team]);

  if (!user || myTeam?.id !== team.id) return null;
  const isLeader = team.members.some((member) => member.isLeader && member.id === user.id);

  // The page and the session both show the team, so both load it again
  async function reload() {
    isReloading.current = true;
    onChange();
    await refresh();
  }

  // Keyed by account: someone else who signs in must not save what this one typed
  return (
    <div key={user.id} className="team-tools" ref={rootRef} tabIndex={-1}>
      <Section title={t('teamTools.project.title')} eyebrow={t('teamTools.publicEditable')}>
        <ProjectForm team={team} onSaved={reload} />
      </Section>
      {isLeader && (
        <>
          <Section title={t('teamTools.settings.title')} eyebrow={t('teamTools.leaderOnly')}>
            <TeamSettings team={team} onSaved={reload} />
          </Section>
          <Section title={t('teamTools.members.title')} eyebrow={t('teamTools.leaderOnly')}>
            <Members team={team} onChange={reload} />
          </Section>
          <Section title={t('teamTools.inviteLink.title')} eyebrow={t('teamTools.leaderOnly')}>
            <InviteLink teamId={team.id} onChange={reload} />
          </Section>
          <Section title={t('teamTools.requests.title')} eyebrow={t('teamTools.leaderOnly')}>
            <JoinRequests teamId={team.id} onChange={reload} />
          </Section>
          <Section title={t('teamTools.invitations.title')} eyebrow={t('teamTools.leaderOnly')}>
            <Invitations teamId={team.id} memberCount={team.members.length} onChange={reload} />
          </Section>
        </>
      )}
      <Section title={t('teamTools.mentor.title')} eyebrow={t('teamTools.mentor.eyebrow')}>
        {/* The session's mentor: `reload` waits for the session, so the picker gives way as soon as a pick lands */}
        <Mentor teamId={team.id} mentor={myTeam.mentor} isLeader={isLeader} onPicked={reload} />
      </Section>
      <Section title={t('teamTools.leave.title')} eyebrow={t('teamTools.membersOnly')}>
        <LeaveTeam teamId={team.id} isLeader={isLeader} isAlone={team.members.length === 1} onFailed={reload} />
      </Section>
      {isLeader && (
        <Section title={t('teamTools.delete.title')} eyebrow={t('teamTools.leaderOnly')}>
          <DeleteTeam team={team} onFailed={reload} />
        </Section>
      )}
    </div>
  );
}
