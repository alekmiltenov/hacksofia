import { z } from 'zod';
import type { User } from '../generated/prisma/client.js';
import { text } from './fields.js';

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

export const profilePatch = z
  .strictObject({
    ...requiredProfile.shape,
    github: z
      .string()
      .trim()
      .max(39)
      .regex(/^[a-z\d]+(?:-[a-z\d]+)*$/i)
      .nullable(),
    bio: text(1, 300).nullable(),
    allergies: text(1, 200).nullable(),
    locale: z.enum(['bg', 'en']),
  })
  .partial();

export function isProfileComplete(
  profile: Pick<User, keyof z.infer<typeof requiredProfile>>,
) {
  return requiredProfile.safeParse(profile).success;
}
