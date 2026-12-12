import { isExamEvent, getExamTime } from './exam-stats';
import {
  getCollectedAmount,
  getLessonPaymentRecordState,
  getOutstandingAmount,
  getStudentAdvanceCredit,
  isAdvanceCreditPayment,
} from './payment-utils';
import type { CalendarEvent, Evaluation, Payment, Student } from './types';

export type RecordLessonRow = {
  id: string;
  start: Date;
  end: Date;
  services: string;
  status: 'Upcoming' | 'Taken' | 'No-show' | 'Cancelled';
  payment: string;
};

export type RecordExamRow = {
  id: string;
  examTime: Date;
  centre: string;
  result: string;
};

export type RecordPaymentRow = {
  id: string;
  date: Date;
  items: string;
  total: number;
  paid: number;
  due: number;
  method: string;
};

export type RecordEvaluationRow = {
  id: string;
  date: string;
  testType: string;
  result: string;
  faults: string;
};

export type StudentRecord = {
  lessons: RecordLessonRow[];
  exams: RecordExamRow[];
  payments: RecordPaymentRow[];
  evaluations: RecordEvaluationRow[];
  totals: {
    taken: number;
    upcoming: number;
    noShow: number;
    cancelled: number;
    examsPassed: number;
    examsFailed: number;
    billed: number;
    collected: number;
    outstanding: number;
    advanceCredit: number;
  };
};

const PAYMENT_LABELS: Record<string, string> = {
  paid: 'Paid',
  unpaid: 'Billed, unpaid',
  none: 'Not billed',
  'missing-record': 'Check payment',
};

/**
 * Everything the student record PDF shows, worked out from the same sources
 * and rules as the student popup. Oldest first, as a record reads.
 */
export function buildStudentRecord(
  student: Pick<Student, 'id'>,
  events: CalendarEvent[],
  payments: Payment[],
  evaluations: Evaluation[],
  options: { now?: Date; packageCoveredEventIds?: Set<string> } = {}
): StudentRecord {
  const now = (options.now || new Date()).getTime();
  const covered = options.packageCoveredEventIds || new Set<string>();
  const studentEvents = events
    .filter(event => event.studentId === student.id)
    .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  const studentPayments = payments
    .filter(payment => payment.studentId === student.id)
    .sort((a, b) => new Date(a.paymentDate).getTime() - new Date(b.paymentDate).getTime());

  const totals: StudentRecord['totals'] = {
    taken: 0, upcoming: 0, noShow: 0, cancelled: 0, examsPassed: 0, examsFailed: 0,
    billed: 0, collected: 0, outstanding: 0,
    advanceCredit: getStudentAdvanceCredit(payments, student.id),
  };

  const lessons: RecordLessonRow[] = studentEvents.map(event => {
    const lessonStatus = event.lessonStatus || 'scheduled';
    const isPast = new Date(event.start).getTime() <= now;
    const status: RecordLessonRow['status'] = lessonStatus === 'cancelled'
      ? 'Cancelled'
      : lessonStatus === 'no-show'
        ? 'No-show'
        : isPast ? 'Taken' : 'Upcoming';
    if (status === 'Taken') totals.taken += 1;
    else if (status === 'Upcoming') totals.upcoming += 1;
    else if (status === 'No-show') totals.noShow += 1;
    else totals.cancelled += 1;

    const paymentState = getLessonPaymentRecordState(event, studentPayments);
    const payment = covered.has(event.id) && paymentState === 'none'
      ? 'Package'
      : status === 'Cancelled' && paymentState === 'none'
        ? '-'
        : PAYMENT_LABELS[paymentState] || '-';

    return {
      id: event.id,
      start: new Date(event.start),
      end: new Date(event.end),
      services: (event.services || []).map(service => service.name).filter(Boolean).join(', ') || event.title || 'Lesson',
      status,
      payment,
    };
  });

  const exams: RecordExamRow[] = studentEvents
    .filter(event => isExamEvent(event) && (event.lessonStatus || 'scheduled') !== 'cancelled')
    .map(event => {
      const examTime = getExamTime(event);
      let result = examTime.getTime() > now ? 'Upcoming' : 'Result not recorded';
      if (event.lessonStatus === 'no-show') result = 'No-show';
      else if (event.examResult === 'passed') { result = 'Passed'; totals.examsPassed += 1; }
      else if (event.examResult === 'failed') { result = 'Failed'; totals.examsFailed += 1; }
      return { id: event.id, examTime, centre: event.examCenter || '-', result };
    });

  const paymentRows: RecordPaymentRow[] = studentPayments.map(payment => {
    const isCredit = isAdvanceCreditPayment(payment);
    if (!isCredit) {
      totals.billed += Number(payment.total) || 0;
      totals.collected += getCollectedAmount(payment);
      totals.outstanding += getOutstandingAmount(payment);
    }
    return {
      id: payment.id,
      date: new Date(payment.paymentDate),
      items: isCredit
        ? 'Advance credit'
        : (payment.items || []).map(item => (item.quantity > 1 ? `${item.name} x${item.quantity}` : item.name)).join(', ') || '-',
      total: Number(payment.total) || 0,
      paid: Number(payment.paidAmount) || 0,
      due: getOutstandingAmount(payment),
      method: payment.paymentMethod || '-',
    };
  });

  const evaluationRows: RecordEvaluationRow[] = evaluations
    .filter(evaluation => evaluation.studentId === student.id)
    .sort((a, b) => String(a.date).localeCompare(String(b.date)))
    .map(evaluation => ({
      id: evaluation.id,
      date: evaluation.date,
      testType: evaluation.testType,
      result: evaluation.outcome === 'meets'
        ? 'Meets standard'
        : evaluation.outcome === 'does-not-meet'
          ? 'Does not meet'
          : evaluation.verdict ? evaluation.verdict[0].toUpperCase() + evaluation.verdict.slice(1) : '-',
      faults: `${evaluation.minor_count || 0} minor / ${evaluation.major_count || 0} major`,
    }));

  return { lessons, exams, payments: paymentRows, evaluations: evaluationRows, totals };
}
