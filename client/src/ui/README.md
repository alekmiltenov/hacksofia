# UI kit (`src/ui`)

The shared components every new screen is built from: sign-in, account, team tools, the admin area. They codify the
HackSofia look (Roboto Flex 151% / 1000 for display, JetBrains Mono labels, Inter body, square corners, 2–3px lines, hard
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
   For thin accent marks (focus rings, accent text and lines) use `--accent-readable`: the accent on dark areas,
   the area's ink inside light ones (`.ink-block`), where a light accent can't be seen. A new dark surface that
   can sit in a light area goes in its list in `global.css`.
4. **Sizes from `src/styles/tokens.css`**: `--type-*`, `--space-*`, `--border-*`, `--shadow-*` (add the colour:
   `box-shadow: var(--shadow-l) var(--accent-2)`), `--radius-*`, `--control-*`, `--z-*`, `--duration-*`, `--ease-*`,
   `--focus-*`. Display text uses `font-stretch: var(--font-display-stretch)` and `font-weight: var(--font-display-weight)` (global.css, next to the font).
   Phones are `max-width: 640px` (media queries can't use variables). Controls are at least 44px tall on touch
   screens (`@media (pointer: coarse)`), even the `s` sizes.
5. **Built-in words.** `ConfirmDialog` (CANCEL), `ErrorState` (TRY AGAIN), `Dialog` (×), `Table` (loading) and
   `ToastProvider` (dismiss) read them from `common.*` in the language files, so a page can't forget them. Everything
   else is text a page passes in as props, translated. A `ConfirmDialog` that needs other words than CANCEL takes `cancelLabel`.
6. Import each component from its own file: `import Button from '../ui/Button.jsx'`. There's no index file.

**`className`, `ref` and other props.** Every component except the overlays (`Dialog`, `ConfirmDialog`,
`ToastProvider`) follows one rule:
- `className` is added to the **outermost** element, so you can place and size any component in a layout.
- `ref` and every prop not listed below (`name`, `onClick`, `id`, `aria-*`, `data-*`, …) go to the **main** element:
  the native control in `TextInput`, `TextArea`, `Select`, `Checkbox` and `Switch` (for the last three that's inside
  a wrapper); the `<button>`/`<a>` in `Button` and `IconButton`; the outermost element everywhere else.
- React 19 passes `ref` as a normal prop, so no `forwardRef` is needed.
- Inside a `Field`, the Field owns the control's `id`: set it on the `Field`. A control's own `aria-describedby` is
  added to the Field's hint and error, not swapped for them.

## Components

**Actions**
- `Button` — `variant` accent | dark | light | outline | ghost | chip | danger, `size` s | m | l, `shadow`, `loading` (stays focusable, ignores clicks, `aria-busy`), `disabled`; `to` renders a router Link, `href` an `<a>`. A `disabled` or `loading` link has no href and no click handler, so it can't be followed, clicked or tabbed to. `dark` is for light areas; `ghost` is the mono "EMAIL US →" link style (the ink in light areas); `chip` is an on/off filter: give it `aria-pressed` and put the set in a `role="group"` with an `aria-label`; on, it fills with the accent (with the ink in light areas).
- `IconButton` — square button with only an icon; `label` (required) is its accessible name and tooltip. Takes Button props.
- `icons.jsx` — `CloseIcon`, `CheckIcon` for IconButtons.

**Forms** (controlled: `value` + `onChange`; native elements, so they submit with a `<form>`)
- `Field` — `label`, `hint`, `error`, `required`, `id`; wires the control's id, `aria-describedby`, `aria-invalid` and `required`. `group` makes it a fieldset + legend, for RadioGroup, ChipSelect or several checkboxes. A required ChipSelect group adds a hidden "(required)" to its legend (`requiredLabel`); radios announce `required` themselves.
- `TextInput` — one line (`type` text, email, tel, url, …). Inside a Field.
- `TextArea` — several lines. Inside a Field.
- `Select` — native dropdown; `options` [{ value, label }], `placeholder`. Inside a Field.
- `Checkbox` — one yes/no with its own `label` and `hint`. Inside `<Field group>` when it needs an error.
- `Switch` — an on/off setting that applies at once; `label`, `hint`; a checkbox with role switch.
- `RadioGroup` — one of a few: `name`, `options`, `value`, `onChange(value)`, `disabled`. Inside `<Field group>`.
- `ChipSelect` — several from a fixed list (skills): `name`, `options`, `value` (array), `onChange(array)`, `disabled`. Inside `<Field group>`. In a `required` Field, native form validation fails until one is chosen (`requiredMessage` is the browser's message); forms with `noValidate`, like our profile forms, check `value.length` themselves and show the Field `error`.
- `FormError` — summary after a failed submit: `title`, `errors` [{ message, fieldId? }]; with `fieldId` (the Field's `id`) each line links to its field.

**Surfaces**
- `Card` — panel a step off the page with its own background; `shadow` (white edge + accent offset shadow), `dots`, `as` (element).
- `Badge` — short mono caps label; `tone` accent | light | outline | success | warning | danger; `stamp` tilts it.
- `TagList` — row of tags (stack, skills): `items` (strings), `label`.
- `Divider` — horizontal rule; `dashed` for the perforation line.

**Feedback**
- `Alert` — message in the page: `tone` info | success | warning | error, `title`, children, `onDismiss`. Errors and warnings use role alert, the others role status.
- `ToastProvider` + `useToast` — wrap the app once; `const showToast = useToast(); showToast('Saved', { tone: 'success', title })`. Errors stay until dismissed, the rest leave after 6 s, counted only while the toast isn't hovered or focused and the window is in front. Announced through a polite live region. On phones they move to the top while a dialog is open, and the dialog's sheet gets shorter, so a toast never covers its buttons.
- `Spinner` — busy indicator; `label` (screen readers; `null` = decoration), `size` s | m | l.
- `Skeleton` — dotted placeholder while loading; `width`, `height`. Hidden from screen readers.
- `EmptyState` — dashed "nothing here yet" box: `title`, children, `action`, `titleAs` (the title's element, `p`; `h1` when the box is the whole page).
- `ErrorState` — loading failed: `title`, children, `onRetry`, `action` (another way out, shown when there's no `onRetry`), `titleAs`. Role alert.

**Overlays**
- `Dialog` — modal: `open`, `onClose`, `title`, children, `actions`, `size` s | m | l. Focuses the first control (not the ×) or `initialFocusRef`, keeps Tab inside (skipping hidden and disabled controls), makes the rest of the page `inert`, Esc closes, locks page scroll, gives focus back to the opener, `aria-modal`. Dialogs can open from inside dialogs. A bottom sheet on phones. Don't use `autoFocus` inside.
- `ConfirmDialog` — "are you sure?" before anything that can't be undone: `open`, `title`, children, `confirmLabel`, `cancelLabel` (only when not CANCEL), `onConfirm`, `onCancel`, `loading`. Focus starts on Cancel, even when the text has a link.

**Structure**
- `PageHeader` — top of a page: `eyebrow` (wrap a part in `<b>` to colour it; in light areas it sits on an ink chip), `title` (the page's `<h1>`), `description`, `actions`. `titleAs="h2"` heads a section of a longer page (the home sections): the title sizes to itself, so the actions only wrap when they don't fit beside it. A `ghost` button in `actions` lines its text up with the page edge.
- `Section` — titled part of a page (`<h2>`): `title`, `eyebrow`, `actions`, children.
- `Tabs` — views that replace each other: `label`, `tabs` [{ id, label, content }], `value`, `onChange(id)`. ← → Home End. Only the open tab's content is mounted and each tab's panel starts fresh, so keep drafts that must survive a switch in state above the Tabs.
- `Table` — admin lists: `caption`, `columns` [{ key, label, render?, sortable?, sortValue?, align? }], `rows`, `rowKey`, `loading`, `empty`. Click a sortable head to sort; on phones each row becomes a card, every cell labelled and tied to its column header (`headers`). No pagination: the API returns full lists.

## Tests

`npm test` in `client/` (Vitest + Testing Library, jsdom); CI runs it. Tests sit next to the components as `*.test.jsx`;
`conventions.test.jsx` checks the `className`/`ref` rule above for every component.
