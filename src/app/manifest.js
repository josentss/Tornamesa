// Lets phones add Tornamesa to the home screen and open it without browser bars.
// No service worker on purpose: nothing private is cached on the device.
export default function manifest() {
  const icon = (name, size, purpose = 'any') => ({
    src: `/icons/${name}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose,
  });

  return {
    id: '/',
    name: 'Tornamesa',
    short_name: 'Tornamesa',
    description: 'Track the albums you listen to. Rate, review, and keep a diary.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0a0f16',
    theme_color: '#0a0f16',
    lang: 'en',
    categories: ['music', 'social'],
    icons: [
      icon('icon-192', 192),
      icon('icon-512', 512),
      icon('icon-maskable-512', 512, 'maskable'),
    ],
    shortcuts: [
      {
        name: 'Search albums',
        short_name: 'Search',
        url: '/search',
        icons: [icon('icon-192', 192)],
      },
    ],
  };
}
