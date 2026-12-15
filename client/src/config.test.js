import { beforeAll, describe, expect, it } from 'vitest';
import i18n from './i18n/i18n.js';
import { getFacts, getSteps, getTicker } from './config.js';

const EVENT_CONTENT = {
  theme: 'ТЕМА',
  dates: 'ФЕВРУАРИ 2027',
  venue: { name: 'Зала', line: 'Зала · София' },
  signUp: { when: 'ОТВОРЕНО', isOpen: true },
  trackNames: [],
};
const WORDS = { bg: ['1000+ €', 'Награди: 1000+ €.'], en: ['€1,000+', '€1,000+ in prizes.'] };

describe.each(['bg', 'en'])('the prize in %s', (language) => {
  const [amount, stepText] = WORDS[language];
  beforeAll(() => i18n.changeLanguage(language)); // the number's format follows the site language
  const t = i18n.getFixedT(language);
  const withPrize = { ...EVENT_CONTENT, prizeEuros: 1000 };
  const withoutPrize = { ...EVENT_CONTENT, prizeEuros: null };
  const lastStep = (content) => getSteps(content, t).at(-1);
  const prizeFact = (content) => getFacts(content, t).find((fact) => fact.id === 'prizes');

  it('is shown in the facts, the last step and the strip', () => {
    expect(prizeFact(withPrize).value).toBe(amount);
    expect(lastStep(withPrize).text).toContain(stepText);
    expect(getTicker(withPrize, t).some((line) => line.includes(amount))).toBe(true);
  });

  it('is left out everywhere when there is none', () => {
    expect(prizeFact(withoutPrize)).toBeUndefined();
    expect(lastStep(withoutPrize).text).toBe(t('how.pitchTextNoPrize'));
    expect(getTicker(withoutPrize, t).some((line) => line.includes(amount))).toBe(false);
  });
});

it('keeps the theme in the strip when there are tracks', async () => {
  await i18n.changeLanguage('en');
  const trackNames = [{ nameBg: 'Здраве', nameEn: 'Health' }, { nameBg: 'Игри', nameEn: 'Games' }];

  expect(getTicker({ ...EVENT_CONTENT, trackNames }, i18n.t).slice(-2)).toEqual(['THEME: ТЕМА', 'HEALTH · GAMES']);
});
