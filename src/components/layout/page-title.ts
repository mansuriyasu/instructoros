// Mobile header title for each section. Longest prefix wins, so
// /app/students/map shows "Student Map" rather than "Students".
const PAGE_TITLES: [string, string][] = [
  ['/app/students/map', 'Student Map'],
  ['/app/students/form', 'Student'],
  ['/app/students', 'Students'],
  ['/app/schedule', 'Schedule'],
  ['/app/payments/history', 'History'],
  ['/app/payments', 'POS'],
  ['/app/services', 'Services'],
  ['/app/billing', 'Billing'],
  ['/app/settings', 'Settings'],
  ['/app/team', 'Team'],
  ['/app/offline', 'Offline'],
  ['/app/expenses', 'Expenses'],
  ['/app/finance', 'Money'],
  ['/app/evaluations', 'Evaluation'],
  ['/app/notifications', 'Notifications'],
  ['/admin', 'Admin'],
];

export function getPageTitle(pathname: string): string | null {
  if (pathname === '/app') return 'Home';
  const match = PAGE_TITLES
    .filter(([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`))
    .sort((a, b) => b[0].length - a[0].length)[0];
  return match?.[1] ?? null;
}
