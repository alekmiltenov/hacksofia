/** The form after a save: the server's values, except fields typed in while the request was on its way. */
export function keepTyped(now, sent, saved) {
  return Object.fromEntries(Object.entries(now).map(([field, value]) => [field, value === sent[field] ? saved[field] : value]));
}
