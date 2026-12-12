import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStudentRecord } from '../src/lib/student-record';
import type { CalendarEvent, Payment } from '../src/lib/types';

const now = new Date('2026-12-12T12:00:00');
const event = (id: string, start: string, extra: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id, title: 'Lesson', start, end: start.replace('T10', 'T11'), studentId: 's1', studentName: 'Sam',
  services: [{ id: 'g', name: 'G Lesson', price: 50 }], ...extra,
});
const payment = (id: string, extra: Partial<Payment>): Payment => ({
  id, studentId: 's1', studentName: 'Sam', items: [], subtotal: 0, discount: 0, tax: 0, total: 0, totalCost: 0,
  paidAmount: 0, amountDue: 0, paymentMethod: 'Cash', paymentDate: '2026-12-01T10:00:00', status: 'paid', ...extra,
});

test('counts lessons, road tests and money the way the popup does', () => {
  const events = [
    event('a', '2026-12-01T10:00:00'),
    event('b', '2026-12-03T10:00:00', { lessonStatus: 'no-show' }),
    event('c', '2026-12-05T10:00:00', { lessonStatus: 'cancelled' }),
    event('d', '2026-12-08T10:00:00', { examCenter: 'Peterborough', examDateTime: '2026-12-08T10:30:00', examResult: 'passed' }),
    event('e', '2026-12-20T10:00:00'),
    event('x', '2026-12-02T10:00:00', { studentId: 'other' }),
  ];
  const payments = [
    payment('p1', { total: 100, paidAmount: 60, items: [{ id: 'g', name: 'G Lesson', price: 50, quantity: 2, eventId: 'a' } as any] }),
    payment('p2', { total: 200, paidAmount: 200, paymentMethod: 'Advance', items: [{ id: 'advance-payment', name: 'Advance', price: 200, quantity: 1 } as any] }),
    payment('p3', { total: 40, paidAmount: 0, creditApplied: 40, studentId: 's1', items: [{ id: 'x', name: 'Exam', price: 40, quantity: 1, eventId: 'd' } as any] }),
  ];
  const record = buildStudentRecord({ id: 's1' }, events, payments, [], { now });

  assert.deepEqual(record.lessons.map(lesson => lesson.status), ['Taken', 'No-show', 'Cancelled', 'Taken', 'Upcoming']);
  assert.equal(record.lessons.find(lesson => lesson.id === 'a')!.payment, 'Billed, unpaid');
  assert.equal(record.lessons.find(lesson => lesson.id === 'c')!.payment, '-');
  assert.equal(record.lessons.find(lesson => lesson.id === 'e')!.payment, 'Not billed');
  assert.equal(record.exams.length, 1);
  assert.equal(record.exams[0].result, 'Passed');
  assert.equal(record.payments[0].items, 'G Lesson x2');
  assert.equal(record.payments[1].items, 'Advance credit');
  assert.deepEqual(record.totals, {
    taken: 2, upcoming: 1, noShow: 1, cancelled: 1, examsPassed: 1, examsFailed: 0,
    // The advance deposit is not billed or collected; it shows as credit (200 - 40 used).
    billed: 140, collected: 60, outstanding: 80, advanceCredit: 160,
  });
});

test('package lessons show as Package', () => {
  const record = buildStudentRecord({ id: 's1' }, [event('a', '2026-12-01T10:00:00')], [], [], {
    now, packageCoveredEventIds: new Set(['a']),
  });
  assert.equal(record.lessons[0].payment, 'Package');
});
