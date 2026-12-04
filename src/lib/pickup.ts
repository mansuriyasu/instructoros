import type { CalendarEvent } from './types';

/** The lesson's own pickup when one was entered, otherwise the student's home address. */
export function getLessonPickupAddress(
  event: Pick<CalendarEvent, 'customPickupAddress'>,
  homeAddress?: string | null
): string | undefined {
  return event.customPickupAddress?.trim() || homeAddress?.trim() || undefined;
}

/** True when the lesson is picked up somewhere other than the student's home. */
export function hasCustomPickup(event: Pick<CalendarEvent, 'customPickupAddress'>): boolean {
  return Boolean(event.customPickupAddress?.trim());
}
