// Colors and story list shared by the monthly and yearly share images.
export const YEARLY_THEMES = Object.freeze({
  night: { label: 'Night', bg: '#0a0f16', surface: '#131e2c', border: '#2a3645', accent: '#7cc7e8', muted: '#9bacbd', text: '#f0f9ff', shade: '#183143' },
  ocean: { label: 'Ocean', bg: '#0b1520', surface: '#152a3a', border: '#2e5260', accent: '#81cfc6', muted: '#a3c8c8', text: '#f0faf9', shade: '#1b4350' },
  violet: { label: 'Violet', bg: '#131322', surface: '#241e37', border: '#4b3c66', accent: '#b7b1e8', muted: '#c0b4d6', text: '#f5f1ff', shade: '#40305e' },
  moss: { label: 'Moss', bg: '#0d1715', surface: '#182821', border: '#354b41', accent: '#a8c6a4', muted: '#afc2b8', text: '#f0f9ff', shade: '#2b4135' },
});

// In the order the story plays.
export const YEARLY_CARDS = Object.freeze({
  intro: 'Your year',
  insights: 'Year in numbers',
  artists: 'Top five artists',
  collage: 'Cover collage',
  albums: 'Top five albums',
  album: 'Album of the year',
  bookends: 'First and last record',
  summary: 'Year wrapped',
});
