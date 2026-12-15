import { gradeName } from '../../i18n/format.js';

// The profile rules from AGENTS.md §6, checked here the way the backend checks them (server/src/schemas/profile.ts),
// so most mistakes show before saving. The backend stays the judge: its `fields` codes use the same names.

const GRADES = ['8', '9', '10', '11', '12', 'uni1', 'uni2', 'uni3', 'uni4', 'uni5', 'uni6'];
export const SKILLS = ['frontend', 'backend', 'mobile', 'ai_ml', 'data', 'design', 'hardware', 'devops', 'gamedev', 'security', 'business'];
export const TSHIRT_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export function gradeOptions() {
  return GRADES.map((grade) => ({ value: grade, label: gradeName(grade) }));
}

// [min, max] characters after trimming; min 0 = optional
export const LIMITS = { name: [2, 60], school: [2, 100], github: [0, 39], bio: [0, 300], allergies: [0, 200] };
const GITHUB_RE = /^[a-z\d]+(?:-[a-z\d]+)*$/i;
const PHONE_SEPARATORS = /[\s\-.()]/g;
const PHONE_RE = /^(?:\+[1-9]|[0-9])[0-9]{6,14}$/;
const OPTIONAL = ['github', 'bio', 'allergies'];

/** GET /me user → form values: text everywhere, '' for anything not filled in yet. */
export function toForm(user) {
  return {
    name: user.name ?? '',
    school: user.school ?? '',
    grade: user.grade ?? '',
    skills: user.skills ?? [],
    github: user.github ?? '',
    bio: user.bio ?? '',
    tshirtSize: user.tshirtSize ?? '',
    allergies: user.allergies ?? '',
    phone: user.phone ?? '',
  };
}

/** The person's own form also asks for the two consents, which admins can't give for them. */
export function toOwnForm(user) {
  return { ...toForm(user), termsVersion: '', allergiesConsent: user.allergiesConsentAt !== null };
}

/** Form values → PATCH /me body. An emptied optional field is sent as null, which clears it. */
export function toProfileBody(form) {
  const body = { ...form };
  for (const field of ['name', 'school', ...OPTIONAL]) body[field] = form[field].trim();
  body.phone = cleanPhone(form.phone);
  for (const field of OPTIONAL) if (body[field] === '') body[field] = null;
  return body;
}

/** { field: code } for every rule the form breaks; the codes are the backend's (`too_short`, …) plus `required`. */
export function validateProfile(form) {
  const errors = {};
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const length = countCharacters(form[field]);
    if (length === 0 && min > 0) errors[field] = 'required';
    else if (length > 0 && length < min) errors[field] = 'too_short';
    else if (length > max) errors[field] = 'too_long';
  }
  if (!errors.github && form.github.trim() && !GITHUB_RE.test(form.github.trim())) errors.github = 'invalid';
  if (!form.grade) errors.grade = 'required';
  if (form.skills.length === 0) errors.skills = 'required';
  if (!form.tshirtSize) errors.tshirtSize = 'required';
  if (!cleanPhone(form.phone)) errors.phone = 'required';
  else if (!PHONE_RE.test(cleanPhone(form.phone))) errors.phone = 'invalid';
  return errors;
}

/** A failed save's `validation_failed` fields as { field: code }. "skills.0" belongs to the skills field. */
export function toFieldErrors(error) {
  const errors = {};
  for (const [path, code] of Object.entries(error?.fields ?? {})) errors[path.split('.')[0]] ??= code;
  return errors;
}

/** Characters as the backend counts them: an emoji is one. */
export function countCharacters(text) {
  return [...text.trim()].length;
}

// People type "+359 88 812-3456"; the backend wants the bare number, so it's checked and sent like that.
// The "(0)" after a country code is the trunk digit you don't dial from abroad: "+359 (0)88 …" is +35988 …
function cleanPhone(phone) {
  return phone.replace(/^(\s*(?:\+|00)\d+\s*)\(0\)/, '$1').replace(PHONE_SEPARATORS, '');
}
