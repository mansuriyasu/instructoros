export type NavigationApp = 'waze' | 'google' | 'apple';

export const NAVIGATION_APPS: { id: NavigationApp; label: string }[] = [
  { id: 'waze', label: 'Waze' },
  { id: 'google', label: 'Google Maps' },
  { id: 'apple', label: 'Apple Maps' },
];

/** Universal links: each opens its app when installed, or the website otherwise. */
export function getNavigationUrl(app: NavigationApp, address: string): string {
  const destination = encodeURIComponent(address.trim());
  switch (app) {
    case 'waze':
      return `https://waze.com/ul?q=${destination}&navigate=yes`;
    case 'google':
      return `https://www.google.com/maps/dir/?api=1&destination=${destination}`;
    case 'apple':
      return `https://maps.apple.com/?daddr=${destination}`;
  }
}
