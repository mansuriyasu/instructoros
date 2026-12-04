'use client';

import { useEffect, useMemo, useState } from 'react';
import { useForm, useWatch, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { AddressAutocompleteInput } from '@/components/address-autocomplete-input';
import { CalendarEvent, InstructorOption } from '@/lib/types';
import { useStudents } from '@/hooks/use-students';
import { useServices } from '@/hooks/use-services';
import { format, setHours, setMinutes, parse, addMinutes, differenceInMinutes } from 'date-fns';
import { CalendarDays, Clock3, MapPin, MessageSquareText, Trash2, Plus, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
  } from "@/components/ui/alert-dialog"
import { useRouter } from 'next/navigation';
import { useSession } from '@/firebase';

const eventSchema = z.object({
  instructorId: z.string().nullable().optional(),
  studentId: z.string().nullable(),
  date: z.string(),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm).'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Invalid time format (HH:mm).'),
  services: z.array(z.object({
    id: z.string(),
    name: z.string(),
    price: z.number().optional(),
    cost: z.number().optional(),
    discount: z.number().optional(),
  })).optional(),
  notes: z.string().optional(),
  openWhatsApp: z.boolean().default(false),
}).refine(data => {
    const start = parse(data.startTime, 'HH:mm', new Date());
    const end = parse(data.endTime, 'HH:mm', new Date());
    return end > start;
}, {
  message: 'End time must be after start time.',
  path: ['endTime'],
});

type EventFormData = z.infer<typeof eventSchema>;

interface EventDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  event: CalendarEvent | null;
  selectedDate: Date | null;
  onSave: (eventData: Omit<CalendarEvent, 'id'> | CalendarEvent, sendEmail: boolean) => Promise<void> | void;
  onDelete: (eventId: string) => void;
  instructors?: InstructorOption[];
  canManageInstructorSchedules?: boolean;
  initialStudentId?: string;
}

export function EventDialog({
  isOpen,
  onOpenChange,
  event,
  selectedDate,
  onSave,
  onDelete,
  instructors = [],
  canManageInstructorSchedules = false,
  initialStudentId,
}: EventDialogProps) {
  const { students, updateStudent } = useStudents({ load: isOpen });
  const { services: allServices } = useServices({ load: isOpen });
  const { user, role } = useSession();
  const router = useRouter();
  const [isSaving, setIsSaving] = useState(false);
  const [isNotesOpen, setIsNotesOpen] = useState(false);

  const sortedStudents = useMemo(() => {
    if (!students) return [];
    // Display active and booked students, sorted by name
    return [...students]
      .filter(s => s.status === 'active' || s.status === 'booked')
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [students]);

  const form = useForm<EventFormData>({
    resolver: zodResolver(eventSchema),
    defaultValues: {
      instructorId: null,
      studentId: null,
      services: [],
      openWhatsApp: false,
    }
  });

  const { fields, append, remove, replace } = useFieldArray({
    control: form.control,
    name: "services"
  });
  
  const watchedServices = useWatch({ control: form.control, name: 'services' });
  const watchedStartTime = useWatch({ control: form.control, name: 'startTime' });
  const watchedDate = useWatch({ control: form.control, name: 'date' });
  const watchedStudentId = useWatch({ control: form.control, name: 'studentId' });
  const [missingAddress, setMissingAddress] = useState('');
  // A lesson can start somewhere other than home (school, work, a parent's place).
  const [useCustomPickup, setUseCustomPickup] = useState(false);
  const [customPickup, setCustomPickup] = useState('');
  const [customPickupError, setCustomPickupError] = useState('');
  const [serviceWarning, setServiceWarning] = useState('');

  const selectedStudentForAddress = useMemo(() => {
    if (!students || !watchedStudentId || watchedStudentId === 'none') return null;
    return students.find(s => s.id === watchedStudentId) || null;
  }, [students, watchedStudentId]);

  const needsStudentAddress = Boolean(selectedStudentForAddress && !selectedStudentForAddress.address?.trim());
  const needsStudentPhone = Boolean(selectedStudentForAddress && !selectedStudentForAddress.mobileNumber?.trim());

  useEffect(() => {
    if (!isOpen) return;

    const dateToUse = event ? new Date(event.start) : selectedDate;
    if (dateToUse) {
      const defaultInstructorId = event?.instructorId
        || (role === 'schoolInstructor' ? user?.uid : null)
        || (canManageInstructorSchedules ? instructors[0]?.uid : null)
        || user?.uid
        || null;
      let startTimeStr = '';
      if (event) {
        startTimeStr = format(dateToUse, 'HH:mm');
      } else {
        const h = dateToUse.getHours();
        const m = dateToUse.getMinutes();
        if (h === 0 && m === 0) {
          startTimeStr = '09:00'; // Default to 9 AM if midnight (calendar click)
        } else {
          let nextM = m > 0 && m <= 30 ? 30 : 0;
          let nextH = m > 30 ? h + 1 : h;
          if (nextH < 9) { nextH = 9; nextM = 0; }
          if (nextH >= 19) { nextH = 9; nextM = 0; }
          startTimeStr = `${nextH.toString().padStart(2, '0')}:${nextM.toString().padStart(2, '0')}`;
        }
      }

      const initialStartDateTime = parse(`${format(dateToUse, 'yyyy-MM-dd')} ${startTimeStr}`, 'yyyy-MM-dd HH:mm', new Date());

      form.reset({
        instructorId: defaultInstructorId,
        studentId: event?.studentId ?? initialStudentId ?? null,
        date: format(dateToUse, 'yyyy-MM-dd'),
        startTime: startTimeStr,
        endTime: event ? format(new Date(event.end), 'HH:mm') : format(addMinutes(initialStartDateTime, 60), 'HH:mm'),
        services: event?.services ?? [],
        notes: event?.notes ?? '',
        openWhatsApp: false,
      });
      setIsNotesOpen(false);
      setMissingAddress('');
      setServiceWarning('');
      const savedCustomPickup = event?.customPickupAddress?.trim() || '';
      setUseCustomPickup(Boolean(savedCustomPickup));
      setCustomPickup(savedCustomPickup);
      setCustomPickupError('');
    }
  }, [event, selectedDate, isOpen, form, role, user, instructors, canManageInstructorSchedules, initialStudentId]);

  useEffect(() => {
      if (!allServices || !watchedServices || !watchedDate || !watchedStartTime) return;

      const totalDuration = watchedServices.reduce((acc, currentService) => {
          const serviceDetails = allServices.find(s => s.id === currentService.id);
          return acc + (serviceDetails?.duration || 0);
      }, 0);

      const isExamEvent = Boolean(
        event?.examCenter
        || event?.examDateTime
        || event?.examImageDataUri
        || event?.title?.toLowerCase().includes('exam')
      );
      const savedDuration = event
        ? differenceInMinutes(new Date(event.end), new Date(event.start))
        : 0;

      // Exam appointments include pickup, travel, warm-up, early arrival, the
      // exam, and return travel. Their full saved block must not be replaced by
      // the billable service's ordinary lesson duration while editing.
      const effectiveDuration = isExamEvent && savedDuration > 0
        ? savedDuration
        : totalDuration > 0
          ? totalDuration
          : 60;

      try {
        const startDateTime = parse(`${watchedDate} ${watchedStartTime}`, 'yyyy-MM-dd HH:mm', new Date());
        if (!isNaN(startDateTime.getTime())) {
          const endDateTime = addMinutes(startDateTime, effectiveDuration);
          form.setValue('endTime', format(endDateTime, 'HH:mm'), { shouldValidate: true });
        }
      } catch (e) {
        console.error("Error parsing date/time:", e);
      }
  }, [allServices, watchedServices, watchedDate, watchedStartTime, form, event]);


  const onSubmit = async (data: EventFormData) => {
    setIsSaving(true);
    try {
        const finalStartDate = parse(`${data.date} ${data.startTime}`, 'yyyy-MM-dd HH:mm', new Date());
        const finalEndDate = parse(`${data.date} ${data.endTime}`, 'yyyy-MM-dd HH:mm', new Date());

        const finalStudentId = data.studentId === 'none' ? null : data.studentId;

        const selectedStudent = students?.find(s => s.id === finalStudentId);
        const homeAddress = selectedStudent?.address?.trim() || missingAddress.trim();
        const customPickupAddress = selectedStudent && useCustomPickup ? customPickup.trim() : '';
        const addressToUse = customPickupAddress || homeAddress;
        const selectedServices = data.services?.filter(service => service.id && service.id !== 'none') ?? [];
        const selectedInstructorId = data.instructorId || null;

        if (canManageInstructorSchedules && instructors.length > 0 && !selectedInstructorId) {
          form.setError('instructorId', {
            type: 'manual',
            message: 'Choose the instructor who will handle this schedule.',
          });
          return;
        }

        if (finalStudentId && selectedServices.length === 0) {
          setServiceWarning(
            allServices.length > 0
              ? 'Please select a service before scheduling this student.'
              : 'Please add a service in Services before scheduling this student.'
          );
          return;
        }

        if (selectedStudent && useCustomPickup && !customPickupAddress) {
          setCustomPickupError('Enter the pickup location, or choose Home address.');
          return;
        }

        if (selectedStudent && !homeAddress) {
          form.setError('studentId', {
            type: 'manual',
            message: 'This student has no address. Please add an address before scheduling.',
          });
          return;
        }

        if (selectedStudent && !selectedStudent.address?.trim() && homeAddress) {
          await updateStudent({ id: selectedStudent.id, address: homeAddress });
        }

        const eventData = {
          title: selectedStudent ? selectedStudent.name : 'Blocked',
          start: finalStartDate.toISOString(),
          end: finalEndDate.toISOString(),
          instructorId: selectedInstructorId,
          studentId: finalStudentId,
          studentName: selectedStudent?.name ?? 'N/A',
          studentAddress: addressToUse || undefined,
          customPickupAddress: customPickupAddress || null,
          services: selectedServices.map(service => {
              const serviceDetails = allServices.find(item => item.id === service.id || item.name === service.name);
              return {
                id: service.id,
                name: service.name,
                price: serviceDetails?.price ?? service.price,
                cost: serviceDetails?.cost ?? service.cost ?? 0,
                discount: serviceDetails?.discount ?? service.discount ?? 0,
              };
            }),
          notes: data.notes,
        };

        if (event) {
          await onSave({ ...event, ...eventData }, data.openWhatsApp);
        } else {
          await onSave(eventData, data.openWhatsApp);
        }
    } finally {
        setIsSaving(false);
    }
  };

  const handleDelete = () => {
    if (event) {
      onDelete(event.id);
    }
  }

  const handleAddNewStudent = () => {
    onOpenChange(false);
    setTimeout(() => {
      router.push('/app/students/form');
    }, 150);
  }

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-1rem)] max-w-xl overflow-hidden rounded-2xl border-0 bg-background p-0 shadow-2xl [&>button]:text-white sm:rounded-3xl">
        <DialogHeader className="border-b border-border/60 bg-[#0D1B2A] px-5 py-5 pr-14 text-left text-white sm:px-7 sm:py-6">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#F0D080]">Schedule</p>
          <DialogTitle className="mt-1 text-2xl font-bold tracking-tight text-white">
            {event ? 'Edit booking' : 'New booking'}
          </DialogTitle>
          <p className="mt-1 text-sm text-white/65">Set the student, timing, service, and message preference.</p>
        </DialogHeader>
        <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto px-5 py-5 sm:px-7 sm:py-6">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            {canManageInstructorSchedules && (
              <FormField
                control={form.control}
                name="instructorId"
                render={({ field }) => (
                  <FormItem className="rounded-xl border border-border/60 bg-muted/20 p-4">
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Instructor</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value ?? undefined}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Choose instructor" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {instructors.map(instructor => (
                          <SelectItem key={instructor.uid} value={instructor.uid}>
                            {instructor.displayName || instructor.email || 'Instructor'}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            <FormField
              control={form.control}
              name="studentId"
                render={({ field }) => (
                  <FormItem>
                  <div className="mb-2 flex items-center justify-between gap-3">
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Student</FormLabel>
                    <Button type="button" variant="outline" size="sm" className="h-8 rounded-full px-3 text-xs" onClick={handleAddNewStudent}>
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      New student
                    </Button>
                  </div>
                  <Select onValueChange={field.onChange} value={field.value ?? 'none'}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select a student" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="none">None (Block time)</SelectItem>
                      {sortedStudents.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />

            {needsStudentAddress && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950">
                <FormLabel htmlFor="missing-student-address" className="text-sm font-semibold flex items-center gap-2">
                  Student Address Required
                </FormLabel>
                <AddressAutocompleteInput
                  id="missing-student-address"
                  value={missingAddress}
                  onChange={(event) => setMissingAddress(event.target.value)}
                  onAddressSelect={setMissingAddress}
                  placeholder="Enter pickup address before scheduling"
                  className="mt-2 bg-white"
                />
                <p className="mt-2 text-xs text-amber-800">
                  This student profile has no address. The address you enter here will be saved to the profile and used for this schedule.
                </p>
              </div>
            )}

            {selectedStudentForAddress && (
              <div className="rounded-xl border border-border/60 bg-card p-4">
                <div className="mb-3 flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#C9A84C]" />
                  <p className="text-sm font-semibold">Pickup location</p>
                </div>
                <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Pickup location">
                  {[
                    { custom: false, label: 'Home address' },
                    { custom: true, label: 'Different place' },
                  ].map(option => (
                    <button
                      key={option.label}
                      type="button"
                      role="radio"
                      aria-checked={useCustomPickup === option.custom}
                      onClick={() => {
                        setUseCustomPickup(option.custom);
                        setCustomPickupError('');
                      }}
                      className={cn(
                        'h-10 rounded-xl border px-3 text-sm font-medium transition-colors',
                        useCustomPickup === option.custom
                          ? 'border-[#C9A84C] bg-[#C9A84C]/10 text-foreground'
                          : 'border-border bg-background text-muted-foreground hover:bg-muted/50'
                      )}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
                {useCustomPickup ? (
                  <div className="mt-3">
                    <AddressAutocompleteInput
                      id="custom-pickup-address"
                      aria-label="Pickup address for this lesson"
                      value={customPickup}
                      onChange={(event) => {
                        setCustomPickup(event.target.value);
                        setCustomPickupError('');
                      }}
                      onAddressSelect={(address) => {
                        setCustomPickup(address);
                        setCustomPickupError('');
                      }}
                      placeholder="School, work, or another address"
                    />
                    {customPickupError ? (
                      <p className="mt-2 text-xs font-medium text-destructive">{customPickupError}</p>
                    ) : (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Only for this lesson. The student&apos;s home address stays the same.
                      </p>
                    )}
                  </div>
                ) : (
                  selectedStudentForAddress.address?.trim() && (
                    <p className="mt-3 truncate text-xs text-muted-foreground" title={selectedStudentForAddress.address}>
                      {selectedStudentForAddress.address}
                    </p>
                  )
                )}
              </div>
            )}

            {needsStudentPhone && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-950 flex gap-2">
                <p className="text-sm">
                    <strong>Missing Phone Number:</strong> This student has no phone number on file. SMS cannot be sent. You can update this in their profile.
                </p>
              </div>
            )}

            <div className="rounded-xl border border-border/60 bg-card p-4">
              <div className="mb-4 flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-[#C9A84C]" />
                <p className="text-sm font-semibold">When is the lesson?</p>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <FormField
                  control={form.control}
                  name="date"
                  render={({ field }) => (
                    <FormItem className="sm:col-span-3">
                      <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="startTime"
                  render={({ field }) => (
                    <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">From</FormLabel>
                      <FormControl>
                        <Input type="time" {...field} step="1800" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="endTime"
                  render={({ field }) => (
                    <FormItem>
                    <FormLabel className="text-xs font-bold uppercase tracking-wider text-muted-foreground">To</FormLabel>
                      <FormControl>
                        <Input type="time" {...field} step="1800" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            <FormItem className="rounded-xl border border-border/60 bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <FormLabel className="text-sm font-semibold">Services</FormLabel>
                  <p className="mt-0.5 text-xs text-muted-foreground">Choose what this booking includes.</p>
                </div>
                <Clock3 className="h-4 w-4 text-[#C9A84C]" />
              </div>
              <div className="space-y-2">
                {fields.map((field, index) => (
                  <div key={field.id} className="flex items-center gap-2">
                    <FormField
                      control={form.control}
                      name={`services.${index}`}
                      render={({ field: selectField }) => (
                        <Select
                          onValueChange={(value) => {
                            const selectedService = allServices.find(s => s.id === value);
                            if (selectedService) {
                              setServiceWarning('');
                              selectField.onChange({
                                id: selectedService.id,
                                name: selectedService.name,
                                price: selectedService.price,
                                cost: selectedService.cost || 0,
                                discount: selectedService.discount || 0,
                              });
                            }
                          }}
                          value={selectField.value?.id}
                        >
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue placeholder="Select a service" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            {allServices.map(s => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    <Button type="button" variant="ghost" size="icon" onClick={() => {
                      remove(index);
                      setServiceWarning('');
                    }}>
                      <Trash2 className="h-4 w-4 text-muted-foreground" />
                    </Button>
                  </div>
                ))}
              </div>
              {serviceWarning && (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  {serviceWarning}
                </p>
              )}
              {allServices.length === 0 && (
                <div className="mt-2 flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <span>Add a service first before scheduling students.</span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onOpenChange(false);
                  router.push('/app/services');
                    }}
                  >
                    Add Service
                  </Button>
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() => {
                  setServiceWarning('');
                  if (allServices.length === 0) {
                    onOpenChange(false);
                    router.push('/app/services');
                    return;
                  }
                  append({ id: '', name: '', price: 0, cost: 0, discount: 0 });
                }}
              >
                <Plus className="mr-2 h-4 w-4" />
                Add Service
              </Button>
            </FormItem>


            <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
              <Button
                type="button"
                variant="ghost"
                className="h-9 w-full justify-between px-1"
                onClick={() => setIsNotesOpen(current => !current)}
                aria-expanded={isNotesOpen}
              >
                <span className="flex items-center gap-2 font-semibold"><MessageSquareText className="h-4 w-4 text-[#C9A84C]" />{isNotesOpen ? 'Hide notes' : 'Add note'}</span>
                {isNotesOpen ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
              </Button>
              {isNotesOpen && (
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem className="mt-3">
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea {...field} placeholder="Any details about the appointment..." />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}
            </div>

            <FormField
              control={form.control}
              name="openWhatsApp"
              render={({ field }) => (
                <FormItem className="flex flex-row items-start space-x-3 space-y-0 rounded-xl border border-sky-200 bg-sky-50/70 p-4 shadow-sm dark:border-sky-900/50 dark:bg-sky-900/10">
                  <FormControl>
                    <input
                      type="checkbox"
                      checked={field.value}
                      onChange={(e) => field.onChange(e.target.checked)}
                      className="h-4 w-4 mt-0.5 rounded border-gray-300 text-blue-600 focus:ring-blue-600"
                    />
                  </FormControl>
                  <div className="space-y-1 leading-none">
                    <FormLabel className="font-semibold">Email the student after saving</FormLabel>
                    <p className="text-sm text-muted-foreground">
                      Saves the schedule, then emails the lesson details and a calendar invite to the student.
                    </p>
                  </div>
                </FormItem>
              )}
            />

            <DialogFooter className="sticky bottom-0 -mx-5 -mb-5 flex-row items-center justify-between gap-3 border-t border-border/60 bg-background/95 px-5 py-4 backdrop-blur sm:-mx-7 sm:-mb-6 sm:px-7">
                <div>
                 {event && (
                    <AlertDialog>
                        <AlertDialogTrigger asChild>
                            <Button variant="destructive" type="button" size="icon" className="h-10 w-10 rounded-xl">
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                            <AlertDialogHeader>
                            <DialogTitle>Are you sure?</DialogTitle>
                            <AlertDialogDescription>
                                This action cannot be undone. This will permanently delete this event.
                            </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                            <AlertDialogCancel>Cancel</AlertDialogCancel>
                            <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90">Delete</AlertDialogAction>
                            </AlertDialogFooter>
                        </AlertDialogContent>
                    </AlertDialog>
                 )}
                </div>

                <div className="flex gap-2">
                    <Button type="button" variant="outline" className="rounded-xl" onClick={() => onOpenChange(false)} disabled={isSaving}>
                        Cancel
                    </Button>
                    <Button type="submit" className="rounded-xl bg-[#C9A84C] font-semibold text-[#0D1B2A] hover:bg-[#F0D080]" disabled={isSaving}>
                        {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                        {isSaving ? "Saving..." : "Save Event"}
                    </Button>
                </div>
            </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
