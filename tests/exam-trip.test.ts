import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nearestFirstOrder, planExamTrip } from '../src/lib/exam-trip';

const at = (time: string) => new Date(`2027-01-04T${time}:00`);
const hm = (date: Date | null) => (date ? date.toTimeString().slice(0, 5) : null);

test('two students: earliest test drives last, pickups count back from the first lesson', () => {
  const plan = planExamTrip({
    // Pickup order: Sirisha (nearest) then Sai.
    students: [
      { key: 'sirisha', examTime: at('10:56'), lessonMinutes: 50 },
      { key: 'sai', examTime: at('10:22'), lessonMinutes: 50 },
    ],
    legMinutes: [10, 15, 80],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 15,
  });
  const [sirisha, sai] = plan.students;
  assert.equal(hm(sai.lessonStart), '09:02');
  assert.equal(hm(sai.lessonEnd), '09:52');
  assert.equal(hm(sirisha.lessonStart), '08:12');
  assert.equal(hm(sirisha.lessonEnd), '09:02');
  assert.equal(hm(sai.checkIn), '09:52');
  assert.equal(hm(sirisha.checkIn), '10:26');
  // 8:12 - 15 buffer - 80 drive = 6:37 last pickup; -15 and -10 before that.
  assert.equal(hm(sai.pickup), '06:37');
  assert.equal(hm(sirisha.pickup), '06:22');
  assert.equal(hm(plan.leaveStart), '06:12');
  // Leave after the last test (11:26), drop Sai first, then Sirisha, then home.
  assert.equal(hm(plan.leaveCentre), '11:26');
  assert.equal(hm(sai.dropoff), '12:46');
  assert.equal(hm(sirisha.dropoff), '13:01');
  assert.equal(hm(plan.backAtStart), '13:11');
  assert.deepEqual(plan.warnings, []);
});

test('a much later test gets its lesson after the morning tests instead of at dawn', () => {
  const plan = planExamTrip({
    students: [
      { key: 'a', examTime: at('10:22'), lessonMinutes: 50 },
      { key: 'b', examTime: at('10:56'), lessonMinutes: 50 },
      { key: 'c', examTime: at('13:30'), lessonMinutes: 50 },
    ],
    legMinutes: [10, 10, 10, 80],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 0,
  });
  const [a, b, c] = plan.students;
  assert.equal(hm(a.lessonStart), '09:02');
  assert.equal(hm(b.lessonStart), '08:12');
  assert.equal(hm(c.lessonStart), '12:10');
  assert.equal(hm(c.lessonEnd), '13:00');
  assert.equal(hm(plan.arriveCentre), '08:12');
  assert.equal(hm(plan.leaveCentre), '14:00');
});

test('lessons never overlap a check-in or test window', () => {
  const plan = planExamTrip({
    students: [
      { key: 'a', examTime: at('10:00'), lessonMinutes: 60 },
      { key: 'b', examTime: at('11:15'), lessonMinutes: 60 },
    ],
    legMinutes: [10, 10, 60],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 0,
  });
  const [a, b] = plan.students;
  // b's own deadline is 10:45 but the car is busy 9:30-10:30 and only 15 min
  // are free after it, so b's lesson goes before a's: 7:30-8:30, a 8:30-9:30.
  assert.equal(hm(a.lessonStart), '08:30');
  assert.equal(hm(b.lessonStart), '07:30');
  assert.equal(hm(b.lessonEnd), '08:30');
});

test('no lesson: arrive by the first check-in', () => {
  const plan = planExamTrip({
    students: [{ key: 'a', examTime: at('10:00'), lessonMinutes: 0 }],
    legMinutes: [20, 60],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 10,
  });
  assert.equal(plan.students[0].lessonStart, null);
  assert.equal(hm(plan.students[0].pickup), '08:20');
  assert.equal(hm(plan.leaveStart), '08:00');
});

test('warns when two tests are too close for one car', () => {
  const plan = planExamTrip({
    students: [
      { key: 'a', examTime: at('10:00'), lessonMinutes: 0 },
      { key: 'b', examTime: at('10:10'), lessonMinutes: 0 },
    ],
    legMinutes: [10, 10, 60],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 0,
  });
  assert.equal(plan.warnings.length, 1);
});

test('rejects missing legs', () => {
  assert.throws(() => planExamTrip({
    students: [{ key: 'a', examTime: at('10:00'), lessonMinutes: 50 }],
    legMinutes: [10],
    earlyMinutes: 30,
    examMinutes: 30,
    bufferMinutes: 0,
  }));
});

test('nearest-first pickup order follows the closest next stop', () => {
  // 0 = home; students 1..3.
  const matrix: Record<string, number> = {
    '0-1': 30, '0-2': 5, '0-3': 20,
    '2-1': 25, '2-3': 8,
    '3-1': 12,
  };
  const order = nearestFirstOrder(3, (from, to) => matrix[`${from}-${to}`] ?? null);
  assert.deepEqual(order, [1, 2, 0]);
});
