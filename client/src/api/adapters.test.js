import { afterAll, describe, expect, it } from 'vitest';
import i18n from '../i18n/i18n.js';
import { toEventSettings, toPerson, toTeam } from './adapters.js';

const SETTINGS = {
  startsAt: '2027-02-05T16:00:00.000Z',
  endsAt: '2027-02-07T16:00:00.000Z',
  locationBg: 'Примерна зала, ул. Примерна 1',
  locationEn: 'Example Hall, 1 Example St',
  themeEn: 'Example theme',
};

describe('toEventSettings', () => {
  afterAll(() => i18n.changeLanguage('bg'));

  it('follows the site language', async () => {
    await i18n.changeLanguage('bg');
    expect(toEventSettings(SETTINGS)).toMatchObject({
      datesText: expect.stringContaining('февруари 2027'),
      venue: { name: 'Примерна зала' },
    });
    await i18n.changeLanguage('en');
    expect(toEventSettings(SETTINGS)).toMatchObject({
      datesText: expect.stringContaining('February 2027'),
      venue: { name: 'Example Hall' },
    });
  });

  it('shows text an admin wrote only in English to Bulgarian visitors too', async () => {
    await i18n.changeLanguage('bg');
    expect(toEventSettings(SETTINGS).theme).toBe('EXAMPLE THEME');
  });

  it('shows translated placeholders for anything unset', async () => {
    for (const language of ['bg', 'en']) {
      await i18n.changeLanguage(language);
      expect(toEventSettings({})).toMatchObject({
        datesText: i18n.t('event.dateTba'),
        venue: { full: i18n.t('event.venueTba') },
        theme: i18n.t('event.themeUnset').toUpperCase(),
      });
    }
  });
});

describe('toPerson', () => {
  it("keeps the person's avatar doodle, and null when there is none", () => {
    expect(toPerson({ id: 1, avatar: 'v1.abc' }).avatar).toBe('v1.abc');
    expect(toPerson({ id: 1 }).avatar).toBeNull();
    expect(toTeam({ id: 't', name: 'T', members: [{ id: 1, avatar: 'v1.abc' }] }).members[0].avatar).toBe('v1.abc');
  });
});
