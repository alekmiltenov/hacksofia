// The event is in Sofia, so admins read and type Sofia wall-clock time, wherever they are.
// The values are <input type="datetime-local"> strings: "2027-02-05T18:00".

const SOFIA = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Sofia',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
// Sofia is UTC+2 in winter and UTC+3 in summer. Summer first: a time the autumn change repeats means its first pass.
const OFFSETS = ['+03:00', '+02:00'];

/** An API date → the input's value in Sofia time; '' for no date. */
export function toSofiaInput(iso) {
  const date = new Date(iso ?? NaN);
  if (Number.isNaN(date.getTime())) return '';
  const part = Object.fromEntries(SOFIA.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${part.year}-${part.month}-${part.day}T${part.hour}:${part.minute}`;
}

/** The input's value → ISO with Sofia's offset, or null when Sofia has no such time (the hour skipped in spring). */
export function fromSofiaInput(value) {
  return OFFSETS.map((offset) => `${value}:00${offset}`).find((iso) => toSofiaInput(iso) === value) ?? null;
}
