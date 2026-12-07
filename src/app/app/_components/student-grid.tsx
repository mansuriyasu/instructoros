'use client';

import { useEffect, useState, useMemo } from 'react';
import { addMonths, startOfDay } from 'date-fns';
import { useStudents } from '@/hooks/use-students';
import { useEvents } from '@/hooks/use-events';
import { CalendarEvent, Student, StudentStatus } from '@/lib/types';
import { StudentCard } from './student-card';
import { comparePinned } from '@/lib/student-pin';
import { StudentGridHeader } from './student-grid-header';
import { StudentDetailsDialog } from './student-details-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { StudentGridActions } from './student-grid-actions';
import { Button } from '@/components/ui/button';
import { GitMerge, Link2, MapPin, Plus, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useRouter, useSearchParams } from 'next/navigation';
import { StudentIntakeLinkDialog, canCreateIntakeLink } from './student-intake-link-dialog';
import { DuplicateMergeDialog } from './duplicate-merge-dialog';
import { useDoc, useFirestore, useMemoFirebase, useSession, useTenantCollectionPath } from '@/firebase';
import { doc } from 'firebase/firestore';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useNotifications } from '@/hooks/use-notifications';

export type StudentStatusFilter = StudentStatus | 'all' | 'current';

type StudentRecord = Student & { mergedIntoStudentId?: string; mergedAt?: string };
const REGISTRATION_WINDOW_MS = 24 * 60 * 60 * 1000;

function isMergedAuditRecord(student: Student) {
  return Boolean((student as StudentRecord).mergedIntoStudentId);
}

function isRecentSelfRegistration(student: Student) {
  const registeredAt = Date.parse(student.registrationDate);
  const isSelfSubmitted = student.createdVia === 'student-intake' || Boolean(student.registrationCompletedAt || student.privacyAcceptedAt);
  return isSelfSubmitted && Number.isFinite(registeredAt) && registeredAt >= Date.now() - REGISTRATION_WINDOW_MS;
}

function ensureDialogStudent(student: Student | null): Student | null {
  if (!student) return null;

  return {
    ...student,
    name: student.name || '',
    mobileNumber: student.mobileNumber || '',
    email: student.email || '',
    address: student.address || '',
    birthdate: student.birthdate || '',
    licenseNumber: student.licenseNumber || '',
    licenseExpiry: student.licenseExpiry || '',
    licenseType: student.licenseType || 'G2',
    status: student.status || 'active',
    comments: student.comments || '',
    registrationDate: student.registrationDate || new Date(0).toISOString(),
    tags: Array.isArray(student.tags) ? student.tags : [],
    assignedInstructorIds: Array.isArray(student.assignedInstructorIds) ? student.assignedInstructorIds : [],
  };
}

export function StudentGrid() {
  const { students, loading, updateStudent, deleteStudent, mergeStudentGroups } = useStudents();
  const firestore = useFirestore();
  const studentsPath = useTenantCollectionPath('students');
  const currentTime = useMemo(() => new Date(), []);
  const eventRangeStart = useMemo(() => startOfDay(new Date()), []);
  const eventRangeEnd = useMemo(() => addMonths(eventRangeStart, 18), [eventRangeStart]);
  const { events } = useEvents(eventRangeStart, eventRangeEnd);
  const { canManageTenant, role } = useSession();
  const canSendIntakeLink = canCreateIntakeLink(role);
  const inbox = useNotifications();
  const router = useRouter();
  const searchParams = useSearchParams();
  const studentIdParam = searchParams.get('studentId');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StudentStatusFilter>('current');
  const [licenseTypeFilter, setLicenseTypeFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [quickFilter, setQuickFilter] = useState<'all' | 'new'>('all');

  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null);
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);
  const [isDuplicateMergeOpen, setIsDuplicateMergeOpen] = useState(false);
  const [isIntakeLinkOpen, setIsIntakeLinkOpen] = useState(false);
  const [studentPendingDelete, setStudentPendingDelete] = useState<Student | null>(null);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const selectedStudentRef = useMemoFirebase(
    () => (
      firestore && studentsPath && selectedStudent?.id && isDetailsOpen
        ? doc(firestore, studentsPath, selectedStudent.id)
        : null
    ),
    [firestore, isDetailsOpen, selectedStudent?.id, studentsPath]
  );
  const { data: fullSelectedStudent } = useDoc<Student>(selectedStudentRef);
  const dialogStudent = ensureDialogStudent(fullSelectedStudent || selectedStudent);

  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, Student[]>();
    (students || []).forEach(student => {
      if (isMergedAuditRecord(student)) return;
      const name = (student.name || '').trim().toLowerCase().replace(/\s+/g, ' ');
      if (!name) return;
      const key = name;
      groups.set(key, [...(groups.get(key) || []), student]);
    });
    return [...groups.values()].filter(group => group.length > 1);
  }, [students]);

  const unreadRegistrationByStudentId = useMemo(() => new Map(
    inbox.items
      .filter(item => item.type === 'student.registered' && !item.read && item.studentId)
      .map(item => [item.studentId as string, item.id])
  ), [inbox.items]);

  const recentRegistrationIds = useMemo(() => new Set(
    (students || []).filter(isRecentSelfRegistration).map(student => student.id)
  ), [students]);

  const nextLessonByStudentId = useMemo(() => {
    const map = new Map<string, CalendarEvent>();
    const sortedEvents = [...events]
      .filter(event => event.studentId && event.lessonStatus !== 'cancelled' && new Date(event.start) >= currentTime)
      .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());

    sortedEvents.forEach((event) => {
      if (!event.studentId || map.has(event.studentId)) return;
      map.set(event.studentId, event);
    });
    return map;
  }, [events, currentTime]);

  const filteredStudents = useMemo(() => {
    let studentList = (students || []).filter(student => !isMergedAuditRecord(student));
    if (searchTerm.trim() !== '') {
        studentList = studentList.filter(student =>
            (student.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (student.licenseNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (student.mobileNumber || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
            (Array.isArray(student.tags) ? student.tags : []).some(tag => tag && typeof tag === 'string' && tag.toLowerCase().includes(searchTerm.toLowerCase()))
        );
    } else {
      studentList = studentList.filter(student => {
        if (quickFilter !== 'new' && statusFilter === 'current' && !['active', 'booked'].includes(student.status)) return false;
        if (quickFilter !== 'new' && statusFilter !== 'all' && statusFilter !== 'current' && student.status !== statusFilter) return false;
        if (licenseTypeFilter !== 'all' && student.licenseType !== licenseTypeFilter) return false;
        if (tagFilter !== 'all' && !(Array.isArray(student.tags) ? student.tags : []).some(tag => tag && typeof tag === 'string' && tag.toLowerCase() === tagFilter.toLowerCase())) return false;
        return true;
      });
    }

    if (quickFilter === 'new' && searchTerm.trim() === '') {
      studentList = studentList.filter(student => recentRegistrationIds.has(student.id));
    }

    return studentList.sort((a, b) => {
      const pinnedDifference = comparePinned(a, b);
      if (pinnedDifference) return pinnedDifference;
      const unreadDifference = Number(unreadRegistrationByStudentId.has(b.id)) - Number(unreadRegistrationByStudentId.has(a.id));
      if (unreadDifference) return unreadDifference;
      const recentDifference = Number(recentRegistrationIds.has(b.id)) - Number(recentRegistrationIds.has(a.id));
      if (recentDifference) return recentDifference;
      if (recentRegistrationIds.has(a.id) && recentRegistrationIds.has(b.id)) {
        return Date.parse(b.registrationDate) - Date.parse(a.registrationDate);
      }
      return (a.name || '').localeCompare(b.name || '');
    });
      
  }, [students, searchTerm, statusFilter, licenseTypeFilter, tagFilter, quickFilter, recentRegistrationIds, unreadRegistrationByStudentId]);

  const availableTags = useMemo(() => {
    return Array.from(
      new Set((students || []).filter(student => !isMergedAuditRecord(student)).flatMap(student => Array.isArray(student.tags) ? student.tags.filter(t => t && typeof t === 'string') : []))
    ).sort((a, b) => a.localeCompare(b));
  }, [students]);

  useEffect(() => {
    if (!selectedStudent?.id) return;
    const updatedStudent = students?.find(student => student.id === selectedStudent.id);
    if (updatedStudent) {
      setSelectedStudent(updatedStudent);
    }
  }, [students, selectedStudent?.id]);

  useEffect(() => {
    if (!studentIdParam || !students?.length) return;
    const student = students.find(item => item.id === studentIdParam);
    if (!student) return;
    setSelectedStudent(student);
    setIsDetailsOpen(true);
    const params = new URLSearchParams(searchParams.toString());
    params.delete('studentId');
    const nextQuery = params.toString();
    router.replace(`/app/students${nextQuery ? `?${nextQuery}` : ''}`, { scroll: false });
  }, [router, searchParams, studentIdParam, students]);

  const handleCardClick = (student: Student) => {
    setSelectedStudent(student);
    setIsDetailsOpen(true);
    const notificationId = unreadRegistrationByStudentId.get(student.id);
    if (notificationId) void inbox.markRead(notificationId);
  };
  
  const handleEdit = (student: Student) => {
    setIsDetailsOpen(false);
    router.push(`/app/students/form?id=${student.id}`);
  };

  const handleAddNew = () => {
    router.push('/app/students/form');
  }

  const handleScheduleStudent = (studentId: string) => {
    router.push(`/app/schedule?studentId=${encodeURIComponent(studentId)}`);
  };

  const handlePinChange = async (studentId: string, pinnedAt: string | null) => {
    await updateStudent({ id: studentId, pinnedAt });
    if (selectedStudent?.id === studentId) {
      setSelectedStudent(current => (current ? { ...current, pinnedAt } : current));
    }
  };

  const handleStatusChange = async (studentId: string, status: StudentStatus) => {
    const studentToUpdate = students?.find(s => s.id === studentId);
    if (studentToUpdate) {
      await updateStudent({ ...studentToUpdate, status });
      if(selectedStudent?.id === studentId) {
        setSelectedStudent({ ...studentToUpdate, status });
      }
    }
  };
  
  const requestDelete = (studentId: string) => {
    const student = students?.find(item => item.id === studentId);
    if (!student) return;

    setIsDetailsOpen(false);
    setStudentPendingDelete(student);
    // Keep the selected student mounted while Radix closes the details dialog.
    // Unmounting an open dialog can leave its mobile pointer lock on the page.
    window.setTimeout(() => setIsDeleteConfirmOpen(true), 200);
  };

  const handleDelete = async () => {
    if (!studentPendingDelete) return;

    setIsDeleting(true);
    try {
      await deleteStudent(studentPendingDelete.id);
      setIsDeleteConfirmOpen(false);
      setStudentPendingDelete(null);
      setSelectedStudent(null);
      router.refresh();
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      {/* The page name is in the app header; add, link and map live in the floating buttons. */}
      <div className="flex items-center justify-end gap-2 empty:hidden">
          {canManageTenant && duplicateGroups.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setIsDuplicateMergeOpen(true)}
              className="h-11 w-11 rounded-2xl px-0 sm:w-auto sm:gap-2 sm:px-3"
              aria-label={`Merge ${duplicateGroups.length} duplicate groups`}
            >
              <GitMerge className="h-4 w-4" />
              <span className="hidden sm:inline">Merge duplicates{duplicateGroups.length > 0 ? ` (${duplicateGroups.length})` : ''}</span>
            </Button>
          )}
          <div className="hidden md:block">
            <StudentGridActions />
          </div>
      </div>

      <div className="mt-3 flex-1 pb-36">
        <StudentGridHeader
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          licenseTypeFilter={licenseTypeFilter}
          setLicenseTypeFilter={setLicenseTypeFilter}
          tagFilter={tagFilter}
          setTagFilter={setTagFilter}
          availableTags={availableTags}
        />
        {recentRegistrationIds.size > 0 && (
          <div className="mb-3 flex w-fit items-center rounded-lg border bg-muted/40 p-1" aria-label="Student list view">
            <Button
              type="button"
              size="sm"
              variant={quickFilter === 'all' ? 'default' : 'ghost'}
              className="h-8 rounded-md"
              onClick={() => setQuickFilter('all')}
            >
              All students
            </Button>
            <Button
              type="button"
              size="sm"
              variant={quickFilter === 'new' ? 'default' : 'ghost'}
              className="h-8 gap-1.5 rounded-md"
              onClick={() => setQuickFilter('new')}
            >
              <UserPlus className="h-4 w-4" />
              New registrations
              <span className="rounded-full bg-background/80 px-1.5 text-xs text-foreground">{recentRegistrationIds.size}</span>
            </Button>
          </div>
        )}
        {loading ? (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
            {Array.from({ length: 12 }).map((_, i) => (
              <Skeleton key={i} className="h-36 rounded-[24px]" />
            ))}
          </div>
        ) : filteredStudents.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 xl:grid-cols-2 2xl:grid-cols-3">
            {filteredStudents.map((student) => (
              <StudentCard
                key={student.id}
                student={student}
                nextLesson={nextLessonByStudentId.get(student.id)}
                onClick={() => handleCardClick(student)}
                onSchedule={() => handleScheduleStudent(student.id)}
                isNewRegistration={unreadRegistrationByStudentId.has(student.id)}
                showRegistrationTime={recentRegistrationIds.has(student.id)}
              />
            ))}
          </div>
        ) : (
            <div className="text-center py-16 border-2 border-dashed rounded-lg">
                <h3 className="text-lg font-semibold">No students found</h3>
                <p className="text-muted-foreground mt-1">{searchTerm ? 'Your search returned no results.' : 'Try adjusting your filters or adding a new student.'}</p>
            </div>
        )}
      </div>

      {/* Floating actions, above the bottom tab bar on phones. */}
      <div className="fixed bottom-[calc(5.5rem+env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-center gap-3 lg:bottom-8 lg:right-8">
        <Button
          asChild
          variant="outline"
          size="icon"
          className="h-12 w-12 rounded-full bg-card shadow-lg"
        >
          <Link href="/app/students/map" aria-label="Student Map" title="Student Map">
            <MapPin className="h-5 w-5" />
          </Link>
        </Button>
        {canSendIntakeLink ? (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button size="icon" className="h-14 w-14 rounded-full shadow-lg" aria-label="Add student">
                <Plus className="h-6 w-6" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="end" className="w-56 rounded-xl p-1.5">
              <DropdownMenuItem onSelect={handleAddNew} className="cursor-pointer rounded-md py-2.5">
                <UserPlus className="mr-2 h-4 w-4" />
                Add manually
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setIsIntakeLinkOpen(true)} className="cursor-pointer rounded-md py-2.5">
                <Link2 className="mr-2 h-4 w-4" />
                Send registration link
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <Button onClick={handleAddNew} size="icon" className="h-14 w-14 rounded-full shadow-lg" aria-label="Add student">
            <Plus className="h-6 w-6" />
          </Button>
        )}
      </div>
      <StudentIntakeLinkDialog open={isIntakeLinkOpen} onOpenChange={setIsIntakeLinkOpen} />

      <StudentDetailsDialog
        isOpen={isDetailsOpen}
        onOpenChange={setIsDetailsOpen}
        student={dialogStudent}
        onEdit={handleEdit}
        onDelete={requestDelete}
        onStatusChange={handleStatusChange}
        onPinChange={handlePinChange}
      />
      <DuplicateMergeDialog
        groups={duplicateGroups}
        open={isDuplicateMergeOpen}
        onOpenChange={setIsDuplicateMergeOpen}
        onMerge={async (groups) => {
          await mergeStudentGroups(groups.map(group => ({
            primaryId: group.primary.id,
            duplicateIds: group.duplicates.map(duplicate => duplicate.id),
          })));
        }}
      />
      <AlertDialog
        open={isDeleteConfirmOpen}
        onOpenChange={(open) => {
          if (!isDeleting) {
            setIsDeleteConfirmOpen(open);
            if (!open) setStudentPendingDelete(null);
          }
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this student?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete {studentPendingDelete?.name || 'this student'} and all associated data. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting} className="rounded-full">Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={isDeleting}
              onClick={async (event) => {
                event.preventDefault();
                try {
                  await handleDelete();
                } catch {
                  setIsDeleteConfirmOpen(false);
                  setStudentPendingDelete(null);
                }
              }}
              className="rounded-full bg-red-600 text-white shadow-md hover:bg-red-700"
            >
              {isDeleting ? 'Deleting...' : 'Delete'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
