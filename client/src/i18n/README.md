# Languages (Bulgarian and English)

**All new text a visitor can see or hear goes through `t()`**, with a Bulgarian and an English string. That includes
`aria-label`, `alt`, `title`, placeholders and error messages.

The site starts in English; `/bg` is the home page in Bulgarian. The BG / EN switch in the header saves the choice in the browser, and on the home page also changes the address between `/` and `/bg`.

## Add a string

1. Add the same key to `bg.json` and `en.json`.
2. Use it:

```jsx
import { useTranslation } from 'react-i18next';

const { t } = useTranslation();
return <h1>{t('team.title')}</h1>;
```

## Key naming

`area.thing`, in camelCase: `nav.myTeam`, `notFound.message`. The area is the page or component that shows the text;
`common.` is for strings several of them share. Name what the string is for, not what it says.

## Interpolation

```json
{ "teamTools": { "requests": { "acceptDone": "{{name}} се присъедини към отбора." } } }
```

`t('teamTools.requests.acceptDone', { name })`. Never glue translated pieces together: word order differs between languages.

## Plurals

Both languages have two forms, `_one` and `_other`. Pass the number as `count`:

```json
{ "team": { "members_one": "{{count}} участник", "members_other": "{{count}} участници" } }
```

`t('team.members', { count: team.members.length })`

## Dates, numbers, API fields

`format.js` follows the active language:

- `formatDate(settings.registrationDeadline)`: Sofia time; pass `Intl.DateTimeFormat` options to change the format.
  Returns `''` for a missing or invalid date, so give the reader a placeholder:
  `formatDate(settings.registrationDeadline) || t('…')`.
- `formatDateRange(start, end)`: two days of an event, in Sofia time.
- `formatNumber(1500)`
- `localized(track, 'name')`: `nameBg` or `nameEn`, falling back to the other language when one is empty.
  Where it's a text of its own (a bio, an award, the banner), put `lang={fallbackLang(mentor, 'bio')}` on its element: the
  language it fell back to (nothing otherwise), so screen readers read it in the right voice. A single name inside other
  text, like a track's, goes without.
- `personName(person)`: the name, or a placeholder while the profile is empty.
- `skillName('ai_ml')`: a skill key as text.
- `gradeName('uni2')`: a grade (`'8'`–`'12'`, `'uni1'`–`'uni6'`) as text.

A component using these must also call `useTranslation()`, so that it re-renders when the language changes.

## API errors

A failed request throws an `ApiError` (`api/client.js`) with a stable `code`, and for `validation_failed` also `fields`.
`errorMessage(code)` from `format.js` turns either kind of code into text. On a page about someone else (inviting, adding, creating a team for them), use `personErrorMessage(code)`: it says "This person is already in a team" where `errorMessage` says "You're already in a team". Don't show the error's `message`: it's English only.

```jsx
const [error, setError] = useState(null);
// try { await saveProfile(form); } catch (caught) { setError(caught); }

{error && <p role="alert">{errorMessage(error.code)}</p>}
{error?.fields?.name && <p>{errorMessage(error.fields.name)}</p>}
```

An error with no code (the server can't be reached) says to check the connection; a code with no message shows a generic one.
When the backend gets a new code, add it to the `errors` area of both dictionaries; its keys are the codes themselves.
