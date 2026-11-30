// When the dashboard announces the yearly summary: during January, for the year
// that just ended, so December is complete. The date is read in the viewer's
// time zone, so it appears at their own midnight on January 1st.
export function announcedYear(date = new Date(), timeZone = 'UTC') {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: 'numeric' })
    .formatToParts(date);
  const read = (type) => Number(parts.find((part) => part.type === type)?.value);
  return read('month') === 1 ? read('year') - 1 : null;
}
