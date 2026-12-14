'use client';

import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { doc } from 'firebase/firestore';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Car,
  Flag,
  Home,
  Loader2,
  MapPin,
  Plus,
  Route,
  Trash2,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { AddressAutocompleteInput } from '@/components/address-autocomplete-input';
import { useStudents } from '@/hooks/use-students';
import { useServices } from '@/hooks/use-services';
import { useToast } from '@/hooks/use-toast';
import { useFirestore, useSession, updateDocumentNonBlocking } from '@/firebase';
import { compressImage } from '@/lib/image-utils';
import { cn } from '@/lib/utils';
import { nearestFirstOrder, planExamTrip, type TripPlan } from '@/lib/exam-trip';
import { createDriveTimeLookup, type DriveTimeLookup } from '@/lib/trip-travel';
import type { CalendarEvent, InstructorOption, Service } from '@/lib/types';
import { getExamClass, getStudentFirstName, scanExamPhoto } from './exam-scheduler-dialog';

const CUSTOM_CENTRE = '__custom__';
const DEFAULT_LESSON_MINUTES = 50;
/** Above this many students the estimate fallback orders by distance from home only, to keep requests low. */
const MAX_FULL_ORDER_ESTIMATES = 4;
const selectClass = 'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

type TripRow = {
  key: string;
  studentId: string;
  examTime: string; // HH:mm
  serviceIds: string[];
  lessonMinutes: number;
  lessonEdited: boolean;
  imageDataUri: string;
  scanning: boolean;
};

const newRow = (): TripRow => ({
  key: Math.random().toString(36).slice(2, 10),
  studentId: '',
  examTime: '',
  serviceIds: [''],
  lessonMinutes: DEFAULT_LESSON_MINUTES,
  lessonEdited: false,
  imageDataUri: '',
  scanning: false,
});

const isExamCentreService = (service: Service) => /^exam cent(er|re)$/i.test((service.category || '').trim());
const isTestService = (service: Service) => /exam|road test|\btest\b/i.test(service.name);
const clock = (date: Date) => format(date, 'h:mm a');

/** Warm-up length from the chosen services: everything that isn't the test itself. */
function lessonMinutesFor(serviceIds: string[], services: Service[]) {
  const total = serviceIds
    .map(id => services.find(service => service.id === id))
    .filter((service): service is Service => Boolean(service) && !isTestService(service!))
    .reduce((sum, service) => sum + (service.duration || 0), 0);
  return total > 0 ? total : DEFAULT_LESSON_MINUTES;
}

/** 24h "HH:mm" from a scanned time like "10:22 AM" or "10:22". */
function toTimeInput(value?: string) {
  const match = /(\d{1,2}):(\d{2})\s*([ap])?\.?m?\.?/i.exec(value || '');
  if (!match) return '';
  let hours = Number(match[1]) % 12;
  if (!match[3]) hours = Number(match[1]);
  else if (match[3].toLowerCase() === 'p') hours += 12;
  return `${String(hours).padStart(2, '0')}:${match[2]}`;
}

interface GroupExamTripDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSaveTrip: (events: Omit<CalendarEvent, 'id'>[], sendEmail: boolean) => Promise<boolean | void> | boolean | void;
  initialDate?: Date;
  instructors?: InstructorOption[];
  canManageInstructorSchedules?: boolean;
}

export function GroupExamTripDialog({
  isOpen,
  onOpenChange,
  onSaveTrip,
  initialDate,
  instructors = [],
  canManageInstructorSchedules = false,
}: GroupExamTripDialogProps) {
  const { students } = useStudents({ load: isOpen });
  const { services } = useServices({ load: isOpen });
  const { user, profile } = useSession();
  const firestore = useFirestore();
  const { toast } = useToast();

  const [step, setStep] = useState<'details' | 'timeline'>('details');
  const [busy, setBusy] = useState(false);
  const [date, setDate] = useState('');
  const [centreId, setCentreId] = useState('');
  const [customCentre, setCustomCentre] = useState('');
  const [instructorId, setInstructorId] = useState('');
  const [startAddress, setStartAddress] = useState('');
  const [earlyMinutes, setEarlyMinutes] = useState(30);
  const [examMinutes, setExamMinutes] = useState(30);
  const [bufferMinutes, setBufferMinutes] = useState(15);
  const [rows, setRows] = useState<TripRow[]>([newRow(), newRow()]);
  const [order, setOrder] = useState<string[]>([]);
  const [legs, setLegs] = useState<number[]>([]);
  const [legSource, setLegSource] = useState<'google' | 'estimate'>('estimate');
  const [missingLegs, setMissingLegs] = useState(false);
  const [lookup, setLookup] = useState<DriveTimeLookup | null>(null);
  const [sendEmail, setSendEmail] = useState(false);

  const sortedStudents = useMemo(
    () => [...(students || [])].filter(student => student.status !== 'deactivated').sort((a, b) => a.name.localeCompare(b.name)),
    [students]
  );
  const centres = useMemo(() => (services || []).filter(isExamCentreService).sort((a, b) => a.name.localeCompare(b.name)), [services]);
  const billable = useMemo(() => (services || []).filter(service => !isExamCentreService(service)).sort((a, b) => (a.order || 0) - (b.order || 0)), [services]);
  const centreService = centres.find(service => service.id === centreId) || null;
  const centreName = (centreService?.name || customCentre).trim();
  // Drive times and navigation use the street address when the centre has one saved.
  const centreAddress = (centreService ? centreService.address?.trim() : customCentre.trim()) || '';
  const centreDestination = centreAddress || centreName;

  useEffect(() => {
    if (!isOpen) return;
    setStep('details');
    setDate(format(initialDate || new Date(), 'yyyy-MM-dd'));
    setStartAddress((profile as { tripStartAddress?: string } | null)?.tripStartAddress || '');
    setRows([newRow(), newRow()]);
    setCentreId('');
    setCustomCentre('');
    setOrder([]);
    setLegs([]);
    setLookup(null);
    setSendEmail(false);
    setInstructorId(canManageInstructorSchedules ? instructors[0]?.uid || '' : '');
    // Only when the dialog opens; later profile updates must not wipe the form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const updateRow = (key: string, patch: Partial<TripRow>) =>
    setRows(current => current.map(row => (row.key === key ? { ...row, ...patch } : row)));

  const setRowServices = (row: TripRow, serviceIds: string[]) =>
    updateRow(row.key, {
      serviceIds,
      ...(row.lessonEdited ? {} : { lessonMinutes: lessonMinutesFor(serviceIds, billable) }),
    });

  const studentFor = (row: TripRow) => sortedStudents.find(student => student.id === row.studentId);
  const rowsByKey = useMemo(() => new Map(rows.map(row => [row.key, row])), [rows]);
  const examDateTime = (row: TripRow) => new Date(`${date}T${row.examTime}:00`);

  const handleScan = async (row: TripRow, file?: File) => {
    if (!file) return;
    updateRow(row.key, { scanning: true });
    try {
      const forScan = await compressImage(file, 1200, 0.7);
      const forSaving = await compressImage(file, 700, 0.45);
      const { details } = await scanExamPhoto(forScan);
      if (!details) throw new Error('The scan finished without exam details. Please enter them by hand.');
      const scannedName = details.studentName?.trim().toLowerCase();
      const match = scannedName ? sortedStudents.find(student => student.name.trim().toLowerCase() === scannedName) : undefined;
      const testService = billable.find(isTestService);
      updateRow(row.key, {
        scanning: false,
        imageDataUri: forSaving,
        examTime: toTimeInput(details.examTime) || row.examTime,
        studentId: match?.id || row.studentId,
        ...(testService && !row.serviceIds.some(Boolean) ? { serviceIds: [testService.id] } : {}),
      });
      if (details.examDate && /^\d{4}-\d{2}-\d{2}$/.test(details.examDate)) setDate(details.examDate);
      if (details.examCenter && !centreName) {
        const scanned = details.examCenter.toLowerCase();
        const savedCentre = centres.find(service => service.name.toLowerCase().includes(scanned) || scanned.includes(service.name.toLowerCase()));
        if (savedCentre) setCentreId(savedCentre.id);
        else {
          setCentreId(CUSTOM_CENTRE);
          setCustomCentre(details.examCenter);
        }
      }
      if (!match && details.studentName) {
        toast({ title: 'Choose the student', description: `No saved student matches "${details.studentName}".` });
      }
    } catch (error) {
      updateRow(row.key, { scanning: false });
      toast({ title: 'Scan failed', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    }
  };

  const validate = (): string | null => {
    if (!date) return 'Choose the test date.';
    if (!centreName) return 'Choose the test centre.';
    if (!startAddress.trim()) return 'Enter where the trip starts (your home).';
    if (canManageInstructorSchedules && instructors.length > 0 && !instructorId) return 'Choose the instructor.';
    if (rows.length === 0) return 'Add at least one student.';
    const seen = new Set<string>();
    for (const [index, row] of rows.entries()) {
      const student = studentFor(row);
      const label = student?.name || `Student ${index + 1}`;
      if (!student) return `Choose student ${index + 1}.`;
      if (seen.has(student.id)) return `${student.name} is added twice.`;
      seen.add(student.id);
      if (!student.address?.trim()) return `${label} has no home address. Add it to their profile first.`;
      if (!row.examTime || Number.isNaN(examDateTime(row).getTime())) return `Enter ${label}'s test time.`;
      if (!row.serviceIds.some(Boolean)) return `Choose at least one service for ${label}.`;
    }
    return null;
  };

  const addressOf = (key: string) => studentFor(rowsByKey.get(key)!)!.address.trim();

  const loadLegs = async (pickupOrder: string[], driveTime: DriveTimeLookup) => {
    const stops = [startAddress.trim(), ...pickupOrder.map(addressOf), centreDestination];
    const minutes = await Promise.all(stops.slice(1).map((stop, index) => driveTime(stops[index], stop)));
    setMissingLegs(minutes.some(value => value === null));
    setLegs(minutes.map(value => value ?? 30));
  };

  const handleCalculate = async () => {
    const problem = validate();
    if (problem) {
      toast({ title: 'Check the trip', description: problem, variant: 'destructive' });
      return;
    }
    setBusy(true);
    try {
      const savedStart = (profile as { tripStartAddress?: string } | null)?.tripStartAddress || '';
      if (user && firestore && startAddress.trim() !== savedStart) {
        void updateDocumentNonBlocking(doc(firestore, 'users', user.uid), {
          tripStartAddress: startAddress.trim(),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }

      const keys = rows.map(row => row.key);
      const addresses = keys.map(addressOf);
      const firstExam = Math.min(...rows.map(row => examDateTime(row).getTime()));
      // Rough departure time so Google can include morning traffic.
      const departure = new Date(firstExam - 3 * 60 * 60_000);
      const { lookup: driveTime, source } = await createDriveTimeLookup([startAddress, ...addresses, centreDestination], departure);
      setLookup(() => driveTime);
      setLegSource(source);

      // Suggested order: nearest to home first, then nearest to that student, and so on.
      const points = [startAddress.trim(), ...addresses];
      let pickupOrder: string[];
      if (source === 'google' || keys.length <= MAX_FULL_ORDER_ESTIMATES) {
        const pairs = new Map<string, number | null>();
        await Promise.all(points.flatMap((from, i) => points.map(async (to, j) => {
          if (j === 0 || i === j) return;
          pairs.set(`${i}-${j}`, await driveTime(from, to));
        })));
        pickupOrder = nearestFirstOrder(keys.length, (from, to) => pairs.get(`${from}-${to}`) ?? null).map(index => keys[index]);
      } else {
        const fromHome = await Promise.all(addresses.map(address => driveTime(startAddress.trim(), address)));
        pickupOrder = keys
          .map((key, index) => ({ key, minutes: fromHome[index] ?? Infinity }))
          .sort((a, b) => a.minutes - b.minutes)
          .map(item => item.key);
      }
      setOrder(pickupOrder);
      await loadLegs(pickupOrder, driveTime);
      setStep('timeline');
    } catch (error) {
      toast({ title: 'Could not work out the trip', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const moveStop = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= order.length || !lookup) return;
    const next = [...order];
    [next[index], next[target]] = [next[target], next[index]];
    setOrder(next);
    setBusy(true);
    try {
      await loadLegs(next, lookup);
    } finally {
      setBusy(false);
    }
  };

  const plan: TripPlan | null = useMemo(() => {
    if (step !== 'timeline' || order.length === 0 || legs.length !== order.length + 1) return null;
    try {
      return planExamTrip({
        students: order.map(key => {
          const row = rowsByKey.get(key)!;
          return { key, examTime: examDateTime(row), lessonMinutes: row.lessonMinutes };
        }),
        legMinutes: legs,
        earlyMinutes,
        examMinutes,
        bufferMinutes,
      });
    } catch {
      return null;
    }
    // examDateTime only reads `date`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, order, legs, rowsByKey, date, earlyMinutes, examMinutes, bufferMinutes]);

  const nameOf = (key: string) => {
    const student = studentFor(rowsByKey.get(key)!);
    return student ? getStudentFirstName(student.name) : 'Student';
  };

  const timeline = useMemo(() => {
    if (!plan) return [];
    const items: { time: Date; label: string; tone: 'drive' | 'lesson' | 'test' | 'stop' }[] = [
      { time: plan.leaveStart, label: 'Leave home', tone: 'drive' },
      { time: plan.arriveCentre, label: `Arrive at ${centreName}${bufferMinutes > 0 ? ` (${bufferMinutes} min to spare)` : ''}`, tone: 'drive' },
      { time: plan.leaveCentre, label: 'Drive back', tone: 'drive' },
      { time: plan.backAtStart, label: 'Back home', tone: 'drive' },
    ];
    plan.students.forEach(student => {
      const name = nameOf(student.key);
      items.push({ time: student.pickup, label: `Pick up ${name}`, tone: 'stop' });
      if (student.lessonStart && student.lessonEnd) {
        items.push({ time: student.lessonStart, label: `${name}'s lesson on the test routes (until ${clock(student.lessonEnd)})`, tone: 'lesson' });
      }
      items.push({ time: student.checkIn, label: `${name} checks in`, tone: 'test' });
      items.push({ time: student.examStart, label: `${name}'s road test`, tone: 'test' });
      items.push({ time: student.dropoff, label: `Drop off ${name}`, tone: 'stop' });
    });
    return items.sort((a, b) => a.time.getTime() - b.time.getTime());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, centreName, bufferMinutes]);

  const handleSave = async () => {
    if (!plan) return;
    setBusy(true);
    try {
      const tripId = `trip_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const count = plan.students.length;
      const events: Omit<CalendarEvent, 'id'>[] = plan.students.map((studentPlan, index) => {
        const row = rowsByKey.get(studentPlan.key)!;
        const student = studentFor(row)!;
        const chosen = [...new Set(row.serviceIds.filter(Boolean))]
          .map(id => billable.find(service => service.id === id))
          .filter((service): service is Service => Boolean(service));
        if (centreService && !chosen.some(service => service.id === centreService.id)) chosen.push(centreService);
        const testService = chosen.find(isTestService) || chosen[0];
        const lesson = studentPlan.lessonStart && studentPlan.lessonEnd
          ? `Lesson on the test routes: ${clock(studentPlan.lessonStart)} - ${clock(studentPlan.lessonEnd)}.`
          : 'No warm-up lesson.';
        return {
          title: `${getStudentFirstName(student.name)} • ${getExamClass(testService?.name || '', student)} • ${clock(studentPlan.examStart)}`,
          start: studentPlan.pickup.toISOString(),
          end: studentPlan.dropoff.toISOString(),
          instructorId: instructorId || null,
          studentId: student.id,
          studentName: student.name,
          services: chosen.map(service => ({
            id: service.id,
            name: service.name,
            price: service.price,
            cost: service.cost || 0,
            discount: service.discount || 0,
          })),
          // Other students are left out on purpose: notes travel with this student's record.
          notes: [
            `Group road test trip to ${centreName} (${count} students). Pickup stop ${index + 1} of ${count}.`,
            `Pickup: ${clock(studentPlan.pickup)}. ${lesson}`,
            `Check-in: ${clock(studentPlan.checkIn)}. Road test: ${clock(studentPlan.examStart)}. Drop-off: about ${clock(studentPlan.dropoff)}.`,
          ].join('\n'),
          lessonStatus: 'scheduled',
          examCenter: centreName,
          examCenterAddress: centreAddress || null,
          examDateTime: studentPlan.examStart.toISOString(),
          examTripId: tripId,
          ...(row.imageDataUri ? { examImageDataUri: row.imageDataUri } : {}),
        };
      });

      const saved = await onSaveTrip(events, sendEmail);
      if (saved === false) return;
      toast({ title: 'Trip saved', description: `${count} road test bookings added.` });
      onOpenChange(false);
    } catch (error) {
      toast({ title: 'Could not save the trip', description: error instanceof Error ? error.message : String(error), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const minutesInput = (value: number, onChange: (value: number) => void, label: string) => (
    <div className="space-y-1">
      <Label className="text-[11px] font-semibold text-muted-foreground">{label}</Label>
      <div className="flex items-center gap-1">
        <Input type="number" inputMode="numeric" min={0} value={value} onChange={event => onChange(Math.max(0, Number(event.target.value) || 0))} className="h-9 px-2 text-center" />
        <span className="text-xs text-muted-foreground">min</span>
      </div>
    </div>
  );

  const stopNames = ['Home', ...order.map(nameOf), centreName || 'Test centre'];

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-lg overflow-hidden rounded-2xl p-0 sm:rounded-3xl">
        <DialogHeader className="border-b bg-[#0D1B2A] px-5 py-4 pr-12 text-left text-white">
          <DialogTitle className="flex items-center gap-2 text-xl text-white"><Route className="h-5 w-5 text-[#F0D080]" /> Group road test trip</DialogTitle>
          <DialogDescription className="text-white/65">
            {step === 'details'
              ? 'Several students, one car. Lessons happen on the test routes; pickups are worked out backwards.'
              : 'Check the pickup order and drive times. Everything updates as you change them.'}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[calc(100dvh-9rem)] overflow-y-auto px-4 py-4 sm:px-6">
          {step === 'details' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Test date</Label>
                  <Input type="date" value={date} onChange={event => setDate(event.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label>Test centre</Label>
                  <select className={selectClass} value={centreId} onChange={event => setCentreId(event.target.value)}>
                    <option value="">Choose...</option>
                    {centres.map(centre => <option key={centre.id} value={centre.id}>{centre.name}</option>)}
                    <option value={CUSTOM_CENTRE}>Other address</option>
                  </select>
                </div>
                {(centreId === CUSTOM_CENTRE || centres.length === 0) && (
                  <div className="col-span-2">
                    <AddressAutocompleteInput
                      aria-label="Test centre address"
                      value={customCentre}
                      onChange={event => { setCentreId(CUSTOM_CENTRE); setCustomCentre(event.target.value); }}
                      onAddressSelect={address => { setCentreId(CUSTOM_CENTRE); setCustomCentre(address); }}
                      placeholder="DriveTest centre address"
                    />
                  </div>
                )}
                <div className="col-span-2 space-y-1">
                  <Label className="flex items-center gap-1.5"><Home className="h-3.5 w-3.5" /> Trip starts from</Label>
                  <AddressAutocompleteInput
                    aria-label="Trip start address"
                    value={startAddress}
                    onChange={event => setStartAddress(event.target.value)}
                    onAddressSelect={setStartAddress}
                    placeholder="Your home address"
                  />
                  <p className="text-xs text-muted-foreground">Saved for next time.</p>
                </div>
                {canManageInstructorSchedules && instructors.length > 0 && (
                  <div className="col-span-2 space-y-1">
                    <Label>Instructor</Label>
                    <select className={selectClass} value={instructorId} onChange={event => setInstructorId(event.target.value)}>
                      <option value="">Choose...</option>
                      {instructors.map(instructor => (
                        <option key={instructor.uid} value={instructor.uid}>{instructor.displayName || instructor.email || 'Instructor'}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="space-y-3">
                {rows.map((row, index) => (
                  <div key={row.key} className="rounded-xl border bg-card p-3">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-sm font-semibold"><UserRound className="h-4 w-4 text-[#C9A84C]" /> Student {index + 1}</p>
                      <div className="flex items-center gap-1">
                        <label className={cn('inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-xs font-medium', row.scanning && 'pointer-events-none opacity-60')}>
                          {row.scanning ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                          {row.imageDataUri ? 'Rescan' : 'Scan'}
                          <input type="file" accept="image/*" className="sr-only" onChange={event => { void handleScan(row, event.target.files?.[0]); event.target.value = ''; }} />
                        </label>
                        {rows.length > 1 && (
                          <Button type="button" variant="ghost" size="icon" className="h-8 w-8" aria-label={`Remove student ${index + 1}`} onClick={() => setRows(current => current.filter(item => item.key !== row.key))}>
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="grid grid-cols-[1fr_7.5rem] gap-2">
                      <select aria-label={`Student ${index + 1}`} className={selectClass} value={row.studentId} onChange={event => updateRow(row.key, { studentId: event.target.value })}>
                        <option value="">Choose student...</option>
                        {sortedStudents.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}
                      </select>
                      <Input aria-label={`Student ${index + 1} test time`} type="time" value={row.examTime} onChange={event => updateRow(row.key, { examTime: event.target.value })} />
                    </div>
                    {studentFor(row) && !studentFor(row)!.address?.trim() && (
                      <p className="mt-1 text-xs font-medium text-destructive">No home address on this student&apos;s profile.</p>
                    )}
                    <div className="mt-2 space-y-2">
                      {row.serviceIds.map((serviceId, serviceIndex) => (
                        <div key={`${serviceIndex}-${serviceId}`} className="flex items-center gap-2">
                          <select
                            aria-label={`Student ${index + 1} service ${serviceIndex + 1}`}
                            className={selectClass}
                            value={serviceId}
                            onChange={event => {
                              const next = [...row.serviceIds];
                              next[serviceIndex] = event.target.value;
                              setRowServices(row, next);
                            }}
                          >
                            <option value="">Choose service...</option>
                            {billable.map(service => (
                              <option key={service.id} value={service.id} disabled={service.id !== serviceId && row.serviceIds.includes(service.id)}>
                                {service.name}{service.duration ? ` (${service.duration} min)` : ''}
                              </option>
                            ))}
                          </select>
                          {row.serviceIds.length > 1 && (
                            <Button type="button" variant="ghost" size="icon" className="h-9 w-9 shrink-0" aria-label="Remove service" onClick={() => setRowServices(row, row.serviceIds.filter((_, i) => i !== serviceIndex))}>
                              <Trash2 className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-end justify-between gap-3">
                      <Button type="button" variant="outline" size="sm" className="h-8 rounded-full text-xs" disabled={row.serviceIds.includes('')} onClick={() => setRowServices(row, [...row.serviceIds, ''])}>
                        <Plus className="mr-1 h-3.5 w-3.5" /> Service
                      </Button>
                      <div className="w-32">
                        {minutesInput(row.lessonMinutes, value => updateRow(row.key, { lessonMinutes: value, lessonEdited: true }), 'Lesson at test area')}
                      </div>
                    </div>
                  </div>
                ))}
                <Button type="button" variant="outline" className="w-full rounded-xl" onClick={() => setRows(current => [...current, newRow()])}>
                  <Plus className="mr-2 h-4 w-4" /> Add student
                </Button>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-xl border bg-muted/30 p-3">
                {minutesInput(earlyMinutes, setEarlyMinutes, 'Arrive early')}
                {minutesInput(examMinutes, setExamMinutes, 'Test length')}
                {minutesInput(bufferMinutes, setBufferMinutes, 'Extra buffer')}
              </div>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                <Button type="button" onClick={handleCalculate} disabled={busy}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <MapPin className="mr-2 h-4 w-4" />}
                  Work out timings
                </Button>
              </div>
            </div>
          )}

          {step === 'timeline' && (
            <div className="space-y-4">
              <div className="rounded-xl border bg-card p-3">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold"><Car className="h-4 w-4 text-[#C9A84C]" /> Route and drive times</p>
                <ol className="space-y-1">
                  {stopNames.map((name, index) => {
                    const pickupIndex = index - 1;
                    const isPickup = pickupIndex >= 0 && pickupIndex < order.length;
                    return (
                      <li key={`${name}-${index}`}>
                        <div className="flex items-center gap-2">
                          <span className={cn('flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold',
                            isPickup ? 'bg-[#C9A84C]/20 text-[#7a5f14]' : 'bg-[#0D1B2A] text-white')}>
                            {index === 0 ? <Home className="h-3.5 w-3.5" /> : isPickup ? pickupIndex + 1 : <Flag className="h-3.5 w-3.5" />}
                          </span>
                          <span className="min-w-0 flex-1 truncate text-sm font-medium">{name}</span>
                          {isPickup && (
                            <span className="flex shrink-0 gap-0.5">
                              <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={busy || pickupIndex === 0} aria-label={`Pick up ${name} earlier`} onClick={() => moveStop(pickupIndex, -1)}><ArrowUp className="h-3.5 w-3.5" /></Button>
                              <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={busy || pickupIndex === order.length - 1} aria-label={`Pick up ${name} later`} onClick={() => moveStop(pickupIndex, 1)}><ArrowDown className="h-3.5 w-3.5" /></Button>
                            </span>
                          )}
                        </div>
                        {index < stopNames.length - 1 && (
                          <div className="ml-3 flex items-center gap-2 border-l-2 border-dashed border-border py-1 pl-4">
                            <Input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              aria-label={`Drive from ${name} to ${stopNames[index + 1]}`}
                              value={legs[index] ?? 0}
                              onChange={event => setLegs(current => current.map((value, i) => (i === index ? Math.max(0, Number(event.target.value) || 0) : value)))}
                              className="h-8 w-16 px-2 text-center"
                            />
                            <span className="text-xs text-muted-foreground">min drive</span>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <p className="mt-2 text-xs text-muted-foreground">
                  {legSource === 'google' ? 'Drive times from Google Maps.' : 'Drive times are estimates. Check them before saving.'}
                  {missingLegs && ' Some could not be worked out and were set to 30 min.'}
                </p>
              </div>

              {plan?.warnings.map(warning => (
                <p key={warning} className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                  <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" /> {warning}
                </p>
              ))}

              <div className="rounded-xl border border-primary/20 bg-primary/5 p-3">
                <p className="mb-2 text-sm font-semibold">Timeline</p>
                <ol className="space-y-1.5">
                  {timeline.map((item, index) => (
                    <li key={`${item.label}-${index}`} className="flex gap-3 text-sm">
                      <span className="w-[4.5rem] shrink-0 text-right font-semibold tabular-nums">{clock(item.time)}</span>
                      <span className={cn('min-w-0 flex-1 border-l-2 pl-3',
                        item.tone === 'lesson' && 'border-emerald-500',
                        item.tone === 'test' && 'border-rose-500 font-medium',
                        item.tone === 'stop' && 'border-[#C9A84C]',
                        item.tone === 'drive' && 'border-slate-400 text-muted-foreground')}>
                        {item.label}
                      </span>
                    </li>
                  ))}
                </ol>
                {plan && (
                  <p className="mt-3 border-t pt-2 text-xs text-muted-foreground">
                    Each student&apos;s booking runs from their pickup to their drop-off.
                    {bufferMinutes > 0 && ` Includes ${bufferMinutes} min extra buffer on the drive there.`}
                  </p>
                )}
              </div>

              <label className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-3 text-sm">
                <Checkbox checked={sendEmail} onCheckedChange={checked => setSendEmail(Boolean(checked))} />
                <span className="font-medium">Email each student their own pickup time</span>
              </label>

              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setStep('details')} disabled={busy}>Back</Button>
                <Button type="button" onClick={handleSave} disabled={busy || !plan}>
                  {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                  Save trip
                </Button>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
