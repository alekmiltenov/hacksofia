// The date in Sofia as a Date at midnight UTC, the way Prisma reads a DATE column.
export function getSofiaDay(time: Date) {
  // Swedish dates are written YYYY-MM-DD
  return new Date(
    time.toLocaleDateString('sv-SE', { timeZone: 'Europe/Sofia' }),
  );
}
