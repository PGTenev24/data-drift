import type { MetadataRoute } from 'next';

/** Манифест за инсталиране като приложение. */
export default function manifest(): MetadataRoute.Manifest {
  const icon = [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];
  return {
    id: '/',
    name: 'ParkIt',
    short_name: 'ParkIt',
    description: 'Платено паркиране в България — с едно докосване, с карта или SMS.',
    lang: 'bg',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    // Без заключване на ориентацията: екраните са адаптивни (проверени и на 1920×1080), а човек с
    // телефон на стойка или таблет трябва да може да го върти.
    orientation: 'any',
    theme_color: '#1749c9',
    background_color: '#f6f7f9',
    categories: ['navigation', 'travel', 'utilities'],
    icons: [
      { src: '/icons/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Карта', url: '/', icons: icon },
      { name: 'История', url: '/history', icons: icon },
      { name: 'Коли', url: '/vehicles', icons: icon },
    ],
  };
}
