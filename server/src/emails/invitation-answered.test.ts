import { describe, expect, it } from 'vitest';
import { getInvitationAnsweredEmail } from './invitation-answered.js';

describe('getInvitationAnsweredEmail', () => {
  it('uses a neutral fallback when the invitee has no name yet', () => {
    for (const emptyName of ['', '   ']) {
      expect(
        getInvitationAnsweredEmail(emptyName, 'Alpha', true, 'en'),
      ).toEqual({
        subject: 'Your HackSofia invitation was accepted',
        text: 'A participant accepted the invitation and joined the team "Alpha".',
      });
      expect(
        getInvitationAnsweredEmail(emptyName, 'Alpha', false, 'en'),
      ).toEqual({
        subject: 'Your HackSofia invitation was declined',
        text: 'A participant declined the invitation to join the team "Alpha".',
      });
      expect(
        getInvitationAnsweredEmail(emptyName, 'Alpha', true, 'bg'),
      ).toEqual({
        subject: 'Поканата ти в HackSofia беше приета',
        text: 'Участник прие поканата и се присъедини към отбора „Alpha“.',
      });
      expect(
        getInvitationAnsweredEmail(emptyName, 'Alpha', false, 'bg'),
      ).toEqual({
        subject: 'Поканата ти в HackSofia беше отказана',
        text: 'Участник отказа поканата да се присъедини към отбора „Alpha“.',
      });
    }
  });
});
