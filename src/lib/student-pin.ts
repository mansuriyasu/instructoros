import type { Student } from './types';

export function isPinned(student: Pick<Student, 'pinnedAt'>): boolean {
  return Boolean(student.pinnedAt);
}

/**
 * Pinned students first, most recently pinned on top. Returns 0 when both are
 * unpinned so the list's normal order applies.
 */
export function comparePinned(a: Pick<Student, 'pinnedAt'>, b: Pick<Student, 'pinnedAt'>): number {
  const pinDifference = Number(isPinned(b)) - Number(isPinned(a));
  if (pinDifference) return pinDifference;
  if (a.pinnedAt && b.pinnedAt) return Date.parse(b.pinnedAt) - Date.parse(a.pinnedAt);
  return 0;
}
