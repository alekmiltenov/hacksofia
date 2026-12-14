# UI kit (`src/ui`)

The shared components every new screen is built from: sign-in, account, team tools, the admin area. They codify the
HackSofia look (Archivo 125% / 900 for display, Space Mono labels, Inter body, square corners, 2–3px lines, hard
offset shadows, halftone dots) and work in every colour theme, on phones, by keyboard and with screen readers.

See them all, in every state, at **`/styleguide`** while `npm run dev` runs (the page isn't in production builds).
Switch themes there with the COLOUR button.

## Rules

1. **New UI uses these components.** Don't hand-roll buttons, inputs, checkboxes, dialogs, tabs or tables.
2. **Missing something? Add a variant or prop to the kit** (with its CSS next to it, a line here and a demo on
   `/styleguide`) instead of one-off CSS in a page.
3. **Colours only from theme variables**: `--black`, `--white` (they swap on light pages and in the black & white
   themes), the greys mixed from them (`--surface`, `--line-1`, `--line-2`, `--text-2` … `--text-4`), `--accent*`
   (see `utils/theme.js`) and the status colours `--info`, `--success`, `--warning`, `--danger`. Never a hex value.
4. **Sizes from `src/styles/tokens.css`**: `--type-*`, `--space-*`, `--border-*`, `--shadow-*` (add the colour:
   `box-shadow: var(--shadow-l) var(--accent-2)`), `--radius-*`, `--control-*`, `--z-*`, `--duration-*`, `--ease-*`,
   `--focus-*`. Phones are `max-width: 640px` (media queries can't use variables).
5. **Text in props.** Components have English defaults for their few built-in words (`closeLabel`, `dismissLabel`,
   `loadingLabel`, `retryLabel`, `cancelLabel`); pass translated text when i18n lands.
6. Import each component from its own file: `import Button from '../ui/Button.jsx'`. There's no index file.

Every component passes other props (`name`, `onClick`, `aria-*`, `ref`, …) to its main element. React 19 passes
`ref` as a normal prop, so refs reach the native `<input>`, `<button>`, … without `forwardRef`.

## Components

**Actions**
- `Button` — `variant` accent | dark | light | outline | ghost | danger, `size` s | m | l, `shadow`, `loading` (stays focusable, ignores clicks, `aria-busy`), `disabled`; `to` renders a router Link, `href` an `<a>`. `dark` is for light areas; `ghost` is the mono "EMAIL US →" link style.
- `IconButton` — square button with only an icon; `label` (required) is its accessible name and tooltip. Takes Button props.
- `icons.jsx` — `CloseIcon`, `CheckIcon` for IconButtons.

**Forms** (controlled: `value` + `onChange`; native elements, so they submit with a `<form>`)
- `Field` — `label`, `hint`, `error`, `required`, `id`; wires the control's id, `aria-describedby`, `aria-invalid` and `required`. `group` makes it a fieldset + legend, for RadioGroup, ChipSelect or several checkboxes.
- `TextInput` — one line (`type` text, email, tel, url, …). Inside a Field.
- `TextArea` — several lines. Inside a Field.
- `Select` — native dropdown; `options` [{ value, label }], `placeholder`. Inside a Field.
- `Checkbox` — one yes/no with its own `label` and `hint`. Inside `<Field group>` when it needs an error.
- `Switch` — an on/off setting that applies at once; `label`, `hint`; a checkbox with role switch.
- `RadioGroup` — one of a few: `name`, `options`, `value`, `onChange(value)`, `disabled`. Inside `<Field group>`.
- `ChipSelect` — several from a fixed list (skills): `name`, `options`, `value` (array), `onChange(array)`, `disabled`. Inside `<Field group>`.
- `FormError` — summary after a failed submit: `title`, `errors` [{ message, fieldId? }]; with `fieldId` (the Field's `id`) each line links to its field.

**Surfaces**
- `Card` — panel a step off the page with its own background; `shadow` (white edge + accent offset shadow), `dots`, `as` (element).
- `Badge` — short mono caps label; `tone` accent | light | outline | success | warning | danger; `stamp` tilts it.
- `TagList` — row of tags (stack, skills): `items` (strings), `label`.
- `Divider` — horizontal rule; `dashed` for the perforation line.

**Feedback**
- `Alert` — message in the page: `tone` info | success | warning | error, `title`, children, `onDismiss`. Errors and warnings use role alert, the others role status.
- `ToastProvider` + `useToast` — wrap the app once; `const showToast = useToast(); showToast('Saved', { tone: 'success', title })`. Errors stay until dismissed, the rest leave after 6 s. Announced through a polite live region.
- `Spinner` — busy indicator; `label` (screen readers; `null` = decoration), `size` s | m | l.
- `Skeleton` — dotted placeholder while loading; `width`, `height`. Hidden from screen readers.
- `EmptyState` — dashed "nothing here yet" box: `title`, children, `action`.
- `ErrorState` — loading failed: `title`, children, `onRetry`, `retryLabel`. Role alert.

**Overlays**
- `Dialog` — modal: `open`, `onClose`, `title`, children, `actions`, `size` s | m | l. Focuses the first control (not the ×), keeps Tab inside, Esc closes, locks page scroll, gives focus back to the opener, `aria-modal`. A bottom sheet on phones. Don't use `autoFocus` inside.
- `ConfirmDialog` — "are you sure?" before anything that can't be undone: `open`, `title`, children, `confirmLabel`, `onConfirm`, `onCancel`, `loading`. Focus starts on Cancel.

**Structure**
- `PageHeader` — top of a page: `eyebrow` (wrap a part in `<b>` to colour it), `title` (the page's `<h1>`), `description`, `actions`.
- `Section` — titled part of a page (`<h2>`): `title`, `eyebrow`, `actions`, children.
- `Tabs` — views that replace each other: `label`, `tabs` [{ id, label, content }], `value`, `onChange(id)`. ← → Home End.
- `Table` — admin lists: `caption`, `columns` [{ key, label, render?, sortable?, sortValue?, align? }], `rows`, `rowKey`, `loading`, `empty`. Click a sortable head to sort; on phones each row becomes a card. No pagination: the API returns full lists.

## Tests

`npm test` in `client/` (Vitest + Testing Library, jsdom). Tests sit next to the components as `*.test.jsx`.
