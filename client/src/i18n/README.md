# Languages (Bulgarian and English)

**All new text a visitor can see or hear goes through `t()`**, with a Bulgarian and an English string. That includes
`aria-label`, `alt`, `title`, placeholders and error messages.

The site starts in Bulgarian. The BG / EN switch in the header saves the choice in the browser.
The teams, team and badge pages are still hard-coded; they move here in a follow-up (#184).

## Add a string

1. Add the same key to `bg.json` (the default) and `en.json`.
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
{ "team": { "joined": "{{name}} се присъедини към отбора." } }
```

`t('team.joined', { name })`. Never glue translated pieces together: word order differs between languages.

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
- `localized(track, 'name')`: `nameBg` or `nameEn`, falling back to Bulgarian.

A component using these must also call `useTranslation()`, so that it re-renders when the language changes.
