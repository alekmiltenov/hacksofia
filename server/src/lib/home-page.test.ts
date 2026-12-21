import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { createApp } from '../app.js';
import { authOrigin } from './auth.js';
import { db } from './db.js';

const page = await readFile(
  new URL('../../../client/index.html', import.meta.url),
  'utf8',
);
let dist: string;
let site: ReturnType<typeof createApp>;

beforeAll(async () => {
  dist = await mkdtemp(join(tmpdir(), 'hacksofia-home-'));
  await writeFile(join(dist, 'index.html'), page);
  site = createApp(dist);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await db.settings.deleteMany();
});

afterAll(async () => {
  await rm(dist, { recursive: true });
});

it('has the facts and the FAQ in English on / and in Bulgarian on /bg', async () => {
  await db.settings.create({
    data: {
      // 5 February in Sofia
      startsAt: new Date('2027-02-04T22:30Z'),
      endsAt: new Date('2027-02-07T15:00Z'),
      locationBg: 'Капитал Форт, Цариградско шосе 90',
      prizeEuros: 1500,
    },
  });

  const english = await getPage('/');
  expect(english).toContain('<html lang="en"');
  // The dash and the spaces around it depend on the ICU version
  expect(english).toMatch(
    /<h3>Where and when\?<\/h3><p>Капитал Форт, Цариградско шосе 90\. 5\s?-\s?7 February 2027\.<\/p>/,
  );
  expect(english).toContain('<p>Build it, together, at Капитал Форт.</p>');
  expect(english).toContain('Teams are 2-5 people.');
  expect(english).toContain('€1,500+ in prizes.');

  const bulgarian = await getPage('/bg');
  expect(bulgarian).toContain('<html lang="bg"');
  expect(bulgarian).toContain('<h3>Кой може да участва?</h3>');
  expect(bulgarian).toMatch(
    /<p>Капитал Форт, Цариградско шосе 90 · 5.+7.февруари.2027.г\.<\/p>/,
  );
  expect(bulgarian).toMatch(/name="description" content="[^"]*хакатон/);

  for (const html of [english, bulgarian]) {
    expect(html).not.toMatch(/\{\{|undefined|null/);
  }
});

it('names its own address and the one in the other language', async () => {
  const links = (html: string) =>
    [
      ...html.matchAll(/<link rel="(canonical|alternate)".*? href="(.*?)"/g),
    ].map(([, , href]) => href);
  const both = [`${authOrigin}/`, `${authOrigin}/bg`, `${authOrigin}/`];

  expect(links(await getPage('/'))).toEqual([`${authOrigin}/`, ...both]);
  expect(links(await getPage('/bg'))).toEqual([`${authOrigin}/bg`, ...both]);
});

it('describes the event and the questions as structured data', async () => {
  await db.settings.create({
    data: { startsAt: new Date('2027-02-04T22:30Z') },
  });
  const graph = await getGraph('/');

  expect(graph.map((item) => item['@type'])).toEqual([
    'Organization',
    'Event',
    'FAQPage',
  ]);
  expect(graph[1]).toMatchObject({
    name: 'HackSofia 2027',
    startDate: '2027-02-05',
    isAccessibleForFree: true,
  });
  expect(graph[1]).not.toHaveProperty('endDate');
  expect(graph[1]).not.toHaveProperty('location.name');
});

it('never guesses what an admin has not set', async () => {
  await db.settings.create({
    data: { prizeEuros: null, themeEn: 'Space', themeBg: 'Космос' },
  });
  const html = await getPage('/');

  expect(html).toContain('<p>Venue to be announced. Date TBA.</p>');
  expect(html).toContain('<p>Show it to the judges.</p>');
  expect(html).not.toContain('Space'); // a theme that isn't revealed yet
  expect((await getGraph('/')).map((item) => item['@type'])).toEqual([
    'Organization',
    'FAQPage',
  ]);
});

it.each([
  [{}, 'OPEN NOW'],
  [{ signUpsOpen: false }, 'NOT OPEN YET'],
  [{ registrationDeadline: new Date('2020-01-01') }, 'CLOSED'],
  [{ registrationDeadline: new Date('2099-01-10') }, 'OPEN UNTIL 10 January'],
])('says whether sign-ups are open: %o', async (data, status) => {
  await db.settings.create({ data });
  expect(await getPage('/')).toContain(`<h3>SIGN UP (${status})</h3>`);
});

it('keeps text from the settings inside its place', async () => {
  const locationEn = '</script><script>alert("$&")</script>';
  await db.settings.create({ data: { locationEn, startsAt: new Date() } });

  expect(await getPage('/')).not.toContain('<script>alert');
  expect((await getGraph('/'))[1]).toMatchObject({
    location: { name: locationEn },
  });
});

it.each([
  ['/bg/', '/bg'],
  ['/BG?utm_source=poster', '/bg?utm_source=poster'],
])('sends %s to %s', async (path, address) => {
  await request(site).get(path).expect(301).expect('Location', address);
});

it('leaves the other pages as they are', async () => {
  expect(await getPage('/mentors')).toBe(page);
});

it.each(['/', '/bg'])('still opens %s without the database', async (path) => {
  vi.spyOn(db.settings, 'findUnique').mockRejectedValue(new Error('down'));
  expect(await getPage(path)).toBe(page);
});

it('does not wait long for a slow database', async () => {
  vi.spyOn(db.settings, 'findUnique').mockReturnValue(
    new Promise(() => {}) as never,
  );
  expect(await getPage('/')).toBe(page);
});

async function getPage(path: string) {
  const response = await request(site)
    .get(path)
    .set('Accept', 'text/html')
    .expect(200)
    .expect('Cache-Control', 'no-cache');
  return response.text;
}

async function getGraph(path: string) {
  const [, json] =
    /<script type="application\/ld\+json">(.*?)<\/script>/.exec(
      await getPage(path),
    ) ?? [];
  const data = JSON.parse(json) as { '@graph': Record<string, unknown>[] };
  return data['@graph'];
}
