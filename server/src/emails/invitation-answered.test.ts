import { expect, it } from 'vitest';
import { getInvitationAnsweredEmail } from './invitation-answered.js';

it.each([
  ['en', true, 'A participant accepted'],
  ['en', false, 'A participant declined'],
  ['bg', true, 'Участник прие'],
  ['bg', false, 'Участник отказа'],
] as const)(
  'uses a neutral fallback for an invitee without a name (%s, accepted: %s)',
  (locale, isAccepted, expected) => {
    for (const name of ['', '   ']) {
      const { text } = getInvitationAnsweredEmail(
        name,
        { id: 'team', name: 'Alpha' },
        isAccepted,
        locale,
      );
      expect(text.startsWith(expected)).toBe(true);
    }
  },
);
