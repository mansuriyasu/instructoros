import type { CalendarEvent, Service } from './types';

/** Services in an "Exam Center" / "Exam Centre" category stand for test centres, not billable items. */
export function isExamCentreCategory(category?: string | null): boolean {
  const normalized = (category || '').trim().toLowerCase();
  return normalized === 'exam center' || normalized === 'exam centre';
}

const normalize = (value?: string | null) => (value || '').trim().toLowerCase();

/** The exam-centre service whose name matches the centre on a booking ("Peterborough" matches "Peterborough DriveTest"). */
export function findExamCentreService(services: Service[] | null | undefined, centreName?: string | null): Service | null {
  const centre = normalize(centreName);
  if (!centre) return null;
  const centres = (services || []).filter(service => isExamCentreCategory(service.category));
  return centres.find(service => normalize(service.name) === centre)
    || centres.find(service => {
      const name = normalize(service.name);
      return Boolean(name) && (name.includes(centre) || centre.includes(name));
    })
    || null;
}

/**
 * Where to drive for this booking's road test. In order: an address saved on
 * the booking itself, the matching exam-centre service, then the newest other
 * booking at the same centre that has one saved.
 */
export function getExamCentreAddress(
  event: Pick<CalendarEvent, 'id' | 'examCenter' | 'examCenterAddress'>,
  services: Service[] | null | undefined,
  events: Array<Pick<CalendarEvent, 'id' | 'start' | 'examCenter' | 'examCenterAddress'>> = [],
): string | null {
  const own = event.examCenterAddress?.trim();
  if (own) return own;
  const serviceAddress = findExamCentreService(services, event.examCenter)?.address?.trim();
  if (serviceAddress) return serviceAddress;
  const centre = normalize(event.examCenter);
  if (!centre) return null;
  const previous = events
    .filter(other => other.id !== event.id && normalize(other.examCenter) === centre && other.examCenterAddress?.trim())
    .sort((a, b) => new Date(b.start).getTime() - new Date(a.start).getTime())[0];
  return previous?.examCenterAddress?.trim() || null;
}

/** Map search text to use until a real address is saved, e.g. "Peterborough DriveTest Centre". */
export function examCentreSearchQuery(centreName?: string | null): string | null {
  const name = (centreName || '').trim();
  if (!name) return null;
  return /drive\s*test/i.test(name) ? name : `${name} DriveTest Centre`;
}
