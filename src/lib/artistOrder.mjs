// Ties on date need a fixed order, or releases swap places between sources.
export const byNewest = (a, b) => (b.releaseDate || '').localeCompare(a.releaseDate || '') ||
  String(a.title || '').localeCompare(String(b.title || ''), 'en') || String(a.id).localeCompare(String(b.id));
