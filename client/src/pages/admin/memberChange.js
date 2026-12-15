import i18n from '../../i18n/i18n.js';
import { personErrorMessage } from '../../i18n/format.js';
import { MAX_TEAM_SIZE } from './teamForm.js';

// Shared by the members dialog and the matching view, which both add, move and remove members.

/** "3/5" */
export function memberCount(team) {
  return `${team.members.length}/${MAX_TEAM_SIZE}`;
}

/**
 * The toast for a failed add, move or remove (`action` 'move' or 'remove'): the error's message, plus what the admin
 * can do about it when there's a way out (admin.teams.fix.<action>.<code>, or admin.teams.fix.<code> for both).
 */
export function showMemberError(showToast, error, action) {
  const fixKey = [`admin.teams.fix.${action}.${error.code}`, `admin.teams.fix.${error.code}`].find((key) => i18n.exists(key));
  if (!fixKey) {
    showToast(personErrorMessage(error.code), { tone: 'error' });
    return;
  }
  showToast(i18n.t(fixKey), { tone: 'error', title: personErrorMessage(error.code) });
}
