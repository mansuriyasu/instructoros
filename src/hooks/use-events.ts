'use client';

import { useEffect, useMemo, useState } from 'react';
import { CalendarEvent } from '@/lib/types';
import {
  useFirestore,
  useCollection,
  useMemoFirebase,
  useSession,
  useTenantCollectionPath,
  addDocumentNonBlocking,
  updateDocumentNonBlocking,
  deleteDocumentNonBlocking,
} from '@/firebase';
import { collection, doc, query, where, orderBy } from 'firebase/firestore';
import { useStudents } from './use-students';

type UseEventsOptions = {
  load?: boolean;
};

export function useEvents(startDate?: Date, endDate?: Date, options: UseEventsOptions = {}) {
  const shouldLoadEvents = options.load !== false;
  const firestore = useFirestore();
  const { user, role, activeTenantId, isSessionLoading } = useSession();
  const eventsPath = useTenantCollectionPath('events');
  const { students: allStudents } = useStudents({ load: shouldLoadEvents });
  const startDateIso = startDate?.toISOString();
  const endDateIso = endDate?.toISOString();
  const [assignedEvents, setAssignedEvents] = useState<Array<Omit<CalendarEvent, 'studentAddress'>> | null>(null);
  const [assignedEventsLoading, setAssignedEventsLoading] = useState(false);

  useEffect(() => {
    if (!shouldLoadEvents || role !== 'schoolInstructor' || !user || !activeTenantId || isSessionLoading) {
      setAssignedEvents(null);
      setAssignedEventsLoading(false);
      return;
    }

    let cancelled = false;
    setAssignedEventsLoading(true);
    void user.getIdToken().then(token => fetch('/api/events/assigned', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ tenantId: activeTenantId, startDate: startDateIso, endDate: endDateIso }),
    })).then(async response => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not load assigned lessons.');
      if (!cancelled) setAssignedEvents(result.events || []);
    }).catch(() => {
      if (!cancelled) setAssignedEvents([]);
    }).finally(() => {
      if (!cancelled) setAssignedEventsLoading(false);
    });

    return () => { cancelled = true; };
  }, [activeTenantId, endDateIso, isSessionLoading, role, shouldLoadEvents, startDateIso, user]);

  const eventsQuery = useMemoFirebase(
    () => {
      if (!shouldLoadEvents || !firestore || !eventsPath || isSessionLoading || !role) return null;
      let q = query(collection(firestore, eventsPath));
      
      // A lower bound on end excludes completed history and retains lessons
      // spanning the visible range. Filter the upper start bound locally so
      // this works with the existing single-field index, including long events.
      if (startDateIso && endDateIso) {
        q = query(q, where('end', '>', startDateIso), orderBy('end', 'asc'));
      } else {
        q = query(q, orderBy('start', 'asc'));
      }
      if (role === 'schoolInstructor' && user) return null;

      return q;
    },
    [endDateIso, eventsPath, firestore, isSessionLoading, role, shouldLoadEvents, startDateIso, user]
  );
  
  const filterFn = useMemo(() => {
    return (event: Omit<CalendarEvent, 'studentAddress'>) => {
        if (!startDate || !endDate) return true;
        const eventStart = new Date(event.start);
        const eventEnd = new Date(event.end);
        return eventStart < endDate && eventEnd > startDate;
    };
  }, [startDate?.toISOString(), endDate?.toISOString()]);

  const { data: firestoreEvents, isLoading: firestoreEventsLoading } = useCollection<Omit<CalendarEvent, 'studentAddress'>>(eventsQuery, {
    filter: filterFn
  });
  const events = role === 'schoolInstructor' ? assignedEvents : firestoreEvents;
  const isLoading = role === 'schoolInstructor' ? assignedEventsLoading : firestoreEventsLoading;

  const eventsWithAddress = useMemo(() => {
    if (!events || !allStudents) return [];
    return [...events].sort((a, b) => a.start.localeCompare(b.start)).map(event => {
      const student = allStudents.find(s => s.id === event.studentId);
      return {
        ...event,
        // A lesson-specific pickup wins over the student's home address.
        studentAddress: event.customPickupAddress?.trim() || student?.address,
      };
    });
  }, [events, allStudents]);

  const addEvent = async (event: Omit<CalendarEvent, 'id'>) => {
    if (!firestore || !eventsPath) return;
    const { studentAddress, ...eventToSave } = event; // Don't save address to Firestore
    const eventsRef = collection(firestore, eventsPath);
    return addDocumentNonBlocking(eventsRef, {
      ...eventToSave,
      instructorId: eventToSave.instructorId || user?.uid || null,
      updatedByUid: user?.uid || null,
    });
  };

  const updateEvent = async (event: Partial<CalendarEvent> & { id: string }) => {
    if (!firestore || !eventsPath) return;
    const eventRef = doc(firestore, eventsPath, event.id);

    const { studentAddress, ...eventToSave } = event; // Don't save address to Firestore
    return updateDocumentNonBlocking(eventRef, { ...eventToSave, updatedByUid: user?.uid || null });
  };

  const deleteEvent = async (eventId: string) => {
    if (!firestore || !eventsPath) return;
    const eventRef = doc(firestore, eventsPath, eventId);
    return deleteDocumentNonBlocking(eventRef);
  };

  return { events: eventsWithAddress || [], loading: isLoading, addEvent, updateEvent, deleteEvent };
}
