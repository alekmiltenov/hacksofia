import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { multilineText, text } from './fields.js';

// The doodle is 640 bytes of 2-bit dots. Node skips characters it cannot decode,
// so only a string that re-encodes to itself is exact base64url.
const avatar = z.string().refine((value) => {
  const bytes = Buffer.from(value.slice(3), 'base64url');
  return bytes.length === 640 && value === `v1.${bytes.toString('base64url')}`;
});

// The date of the last important change of the rules or the privacy policy.
// A new date asks everybody to agree again, so a corrected typo keeps the old one.
export const TERMS_VERSION = '2026-12-15';

export const locale = z.enum(['bg', 'en']);

const requiredProfile = z.object({
  name: text(2, 60),
  school: text(2, 100),
  grade: z.enum([
    '8',
    '9',
    '10',
    '11',
    '12',
    'uni1',
    'uni2',
    'uni3',
    'uni4',
    'uni5',
    'uni6',
  ]),
  skills: z
    .array(
      z.enum([
        'frontend',
        'backend',
        'mobile',
        'ai_ml',
        'data',
        'design',
        'hardware',
        'devops',
        'gamedev',
        'security',
        'business',
      ]),
    )
    .min(1)
    .refine((skills) => new Set(skills).size === skills.length),
  tshirtSize: z.enum(['XS', 'S', 'M', 'L', 'XL', 'XXL']),
  phone: z
    .string()
    .trim()
    .regex(/^(?:\+[1-9]|[0-9])[0-9]{6,14}$/),
});

export const profileFields = z
  .strictObject({
    ...requiredProfile.shape,
    github: z
      .string()
      .trim()
      .max(39)
      .regex(/^[a-z\d]+(?:-[a-z\d]+)*$/i)
      .nullable(),
    bio: multilineText(1, 300).nullable(),
    allergies: multilineText(1, 200).nullable(),
    avatar: avatar.nullable(),
    locale,
  })
  .partial();

// Only the participant can agree or dismiss their notice, so these are not in the admins' patch.
export const ownProfilePatch = profileFields
  .extend({
    termsVersion: z.literal(TERMS_VERSION).optional(),
    allergiesConsent: z.literal(true).optional(),
    placedInTeamId: z.null().optional(),
  })
  .refine((patch) => Object.keys(patch).length > 0)
  .refine(
    (patch) => Boolean(patch.allergies) === Boolean(patch.allergiesConsent),
    { path: ['allergiesConsent'] },
  );

export function isProfileComplete(
  profile: Pick<User, keyof z.infer<typeof requiredProfile> | 'termsVersion'>,
) {
  return (
    profile.termsVersion === TERMS_VERSION &&
    requiredProfile.safeParse(profile).success
  );
}
