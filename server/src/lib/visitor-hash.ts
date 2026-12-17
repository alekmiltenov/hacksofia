import { createHmac, randomBytes } from 'node:crypto';

let salt = { day: 0, value: randomBytes(32) };

// The same for one browser all day. The salt is only in memory and is replaced
// every day, so nobody can turn a saved hash back into an address or follow a
// person from one day to the next. A restart counts people of that day again.
export function getVisitorHash(day: Date, ip: string, browser: string) {
  if (salt.day !== day.getTime()) {
    salt = { day: day.getTime(), value: randomBytes(32) };
  }
  return createHmac('sha256', salt.value)
    .update(JSON.stringify([ip, browser]))
    .digest('base64url');
}
