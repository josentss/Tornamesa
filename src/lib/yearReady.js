// When the dashboard announces the yearly summary: during December for the year
// that is ending, and during January for the year that just ended. The date is
// read in the viewer's time zone.
export function announcedYear(date = new Date(), timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' })
    .formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  if (read('month') === 12) return read('year');
  if (read('month') === 1) return read('year') - 1;
  return null;
}
