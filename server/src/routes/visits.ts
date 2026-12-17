import { Router, type Request } from 'express';
import { getSession } from '../lib/auth.js';
import { db } from '../lib/db.js';
import { createRateLimiter, getVisitorIp } from '../lib/rate-limit.js';
import { requireSiteOrigin } from '../lib/require-site-origin.js';
import { getRole } from '../lib/roles.js';
import { getSofiaDay } from '../lib/sofia-day.js';
import { getSource } from '../lib/visit-source.js';
import { getVisitorHash } from '../lib/visitor-hash.js';
import { noInput } from '../schemas/fields.js';
import { visitReport } from '../schemas/visits.js';

const BOTS = /bot|crawl|spider|headless|lighthouse/i;

export const visits = Router();

// Each browser reports after a few seconds and whenever its tab is hidden.
visits.post('/', createRateLimiter(), async (req, res) => {
  noInput.parse(req.query);
  const report = visitReport.parse(req.body);
  requireSiteOrigin(req, 'Report visits from the site.');

  const browser = req.get('User-Agent');
  const session = await getSession(req.headers.cookie);
  const user =
    session && (await db.user.findUnique({ where: { id: session.user.id } }));
  const isOrganizer = user && getRole(user) !== 'participant';
  if (!browser || BOTS.test(browser) || isOrganizer) {
    return res.status(204).end();
  }

  const day = getSofiaDay(new Date());
  const visitorHash = getVisitorHash(day, getVisitorIp(req), browser);
  const hasSignedUp =
    user && getSofiaDay(user.createdAt).getTime() === day.getTime();
  await db.$transaction(async (tx) => {
    // Where the person came from stays as their first visit of the day said.
    await tx.visit.createMany({
      data: {
        day,
        visitorHash,
        source: getSource(report.utmSource, report.referrer),
        ...getPlace(req),
        isOnPhone: /Mobi/.test(browser),
      },
      skipDuplicates: true,
    });
    await tx.visit.update({
      where: { day_visitorHash: { day, visitorHash } },
      data: {
        ...(report.hasInteracted && { hasInteracted: true }),
        ...(hasSignedUp && { hasSignedUp }),
      },
    });
    // Always in the same order, or two reports of one visitor lock each other out.
    for (const [section, seconds] of Object.entries(report.seconds).sort()) {
      await tx.sectionTime.upsert({
        where: { day_visitorHash_section: { day, visitorHash, section } },
        create: { day, visitorHash, section, seconds },
        update: { seconds: { increment: seconds } },
      });
    }
  });
  return res.status(204).end();
});

// Cloudflare's guess from the address: the country always, the city once "Add
// visitor location headers" is on. Never anything more exact.
function getPlace(req: Request) {
  const country = req.get('CF-IPCountry');
  const city = req.get('CF-IPCity');
  return {
    // XX is unknown and T1 is the Tor network
    country: country && /^(?!XX)[A-Z]{2}$/.test(country) ? country : null,
    // Node reads header bytes as Latin-1, Cloudflare writes them as UTF-8
    city: city ? Buffer.from(city, 'latin1').toString().slice(0, 100) : null,
  };
}
