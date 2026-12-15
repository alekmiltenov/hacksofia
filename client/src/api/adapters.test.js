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

  it('has no prize until the settings say so', () => {
    expect(toEventSettings({}).prizeEuros).toBeNull();
    expect(toEventSettings({ prizeEuros: 1000 }).prizeEuros).toBe(1000);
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

describe('toEventSettings calendar', () => {
  it('marks the event days in the first month, by Sofia date', () => {
    expect(toEventSettings(SETTINGS).calendar).toEqual({ year: 2027, month: 2, firstDay: 5, lastDay: 7 });
    // 22:30 UTC on 30 January is already 31 January in Sofia
    expect(toEventSettings({ startsAt: '2027-01-30T22:30:00.000Z', endsAt: '2027-01-31T10:00:00.000Z' }).calendar).toMatchObject({ firstDay: 31, lastDay: 31 });
  });

  it('marks to the end of the month when the event runs into the next one', () => {
    const raw = { startsAt: '2027-01-29T10:00:00.000Z', endsAt: '2027-02-01T10:00:00.000Z' };
    expect(toEventSettings(raw).calendar).toEqual({ year: 2027, month: 1, firstDay: 29, lastDay: 31 });
  });

  it('marks one day without an end date, and nothing without a start', () => {
    expect(toEventSettings({ startsAt: SETTINGS.startsAt }).calendar).toMatchObject({ firstDay: 5, lastDay: 5 });
    expect(toEventSettings({}).calendar).toBeNull();
  });
});

describe('toPerson', () => {
  it("keeps the person's avatar doodle, and null when there is none", () => {
    expect(toPerson({ id: 'a', skills: [], avatar: 'v1.abc' }).avatar).toBe('v1.abc');
    expect(toPerson({ id: 'a', skills: [], avatar: null }).avatar).toBeNull();
    expect(toTeam({ members: [{ id: 'a', skills: [], avatar: 'v1.abc' }], project: {} }).members[0].avatar).toBe('v1.abc');
  });
});
