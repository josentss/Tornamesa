// When the dashboard announces the yearly summary: during January, for the year
// that just ended, so December is complete. The date is read in the viewer's
// time zone, so it appears at their own midnight on January 1st.
export function announcedYear(date = new Date(), timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' })
    .formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  return read('month') === 1 ? read('year') - 1 : null;
}

// December 31st, by the viewer's clock: the year that is closing and the seconds left.
export function closingYear(date = new Date(), timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  if (read('month') !== 12 || read('day') !== 31) return null;
  const elapsed = read('hour') * 3600 + read('minute') * 60 + read('second');
  return { year: read('year'), seconds: 86400 - elapsed };
}
