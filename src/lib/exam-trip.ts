/**
 * Group road test trips: one car, one instructor, several students with road
 * tests at the same centre on the same day.
 *
 * Route: start (instructor's home) -> each pickup in order -> test centre.
 * Warm-up lessons happen on the test routes near the centre, never on the way.
 * The car is needed for every check-in and test, so no lesson can run while
 * another student is checking in or on their test. Each lesson is placed as
 * close to its own student's test as those rules allow, and the pickups are
 * then counted backwards from the first thing that happens at the centre.
 */

const MINUTE = 60_000;

export type TripStudentInput = {
  key: string;
  examTime: Date;
  /** Warm-up lesson length on the test routes; 0 for no lesson. */
  lessonMinutes: number;
};

export type TripPlanInput = {
  /** Students in pickup order. */
  students: TripStudentInput[];
  /**
   * Drive minutes for each leg, length students.length + 1:
   * start -> 1st pickup, 1st -> 2nd, ..., last pickup -> test centre.
   * The drive back uses the same legs in reverse.
   */
  legMinutes: number[];
  /** How early a student must be at the centre before their test. */
  earlyMinutes: number;
  /** How long the car is tied up by one test after it starts. */
  examMinutes: number;
  /** Extra time added to the drive there for traffic or weather. */
  bufferMinutes: number;
};

export type TripStudentPlan = {
  key: string;
  pickup: Date;
  lessonStart: Date | null;
  lessonEnd: Date | null;
  checkIn: Date;
  examStart: Date;
  examEnd: Date;
  dropoff: Date;
};

export type TripPlan = {
  leaveStart: Date;
  arriveCentre: Date;
  leaveCentre: Date;
  backAtStart: Date;
  /** In pickup order. */
  students: TripStudentPlan[];
  /** Problems the instructor should see before saving. */
  warnings: string[];
};

type Block = { start: number; end: number };

const clampMinutes = (value: number) => (Number.isFinite(value) && value > 0 ? Math.round(value) : 0);

/** Latest end time <= deadline for a block of `length` ms that overlaps none of `blocks`. */
function latestFreeEnd(deadline: number, length: number, blocks: Block[]): number {
  let end = deadline;
  let moved = true;
  while (moved) {
    moved = false;
    for (const block of blocks) {
      if (block.start < end && block.end > end - length) {
        end = block.start;
        moved = true;
      }
    }
  }
  return end;
}

export function planExamTrip(input: TripPlanInput): TripPlan {
  const { students } = input;
  if (students.length === 0) throw new Error('Add at least one student.');
  if (input.legMinutes.length !== students.length + 1) {
    throw new Error('Each leg of the trip needs a drive time.');
  }

  const early = clampMinutes(input.earlyMinutes) * MINUTE;
  const examLength = clampMinutes(input.examMinutes) * MINUTE;
  const buffer = clampMinutes(input.bufferMinutes) * MINUTE;
  const legs = input.legMinutes.map(minutes => clampMinutes(minutes) * MINUTE);
  const warnings: string[] = [];

  // The car is at the centre from each check-in until that test ends.
  const busy = students.map(student => ({
    key: student.key,
    start: student.examTime.getTime() - early,
    end: student.examTime.getTime() + examLength,
  }));
  // Checking in at the counter while another student is out on a test is
  // fine; two tests needing the car at once is not.
  const examTimes = students.map(student => student.examTime.getTime()).sort((a, b) => a - b);
  for (let index = 1; index < examTimes.length; index += 1) {
    if (examTimes[index] < examTimes[index - 1] + examLength) {
      warnings.push('Two tests are too close together for one car: a test starts before the previous one ends.');
      break;
    }
  }

  // Earliest test first: it gets the slot right before its own check-in, the
  // next student gets the latest slot still free before theirs, and so on.
  const lessons = new Map<string, Block>();
  const taken: Block[] = busy.map(({ start, end }) => ({ start, end }));
  for (const student of [...students].sort((a, b) => a.examTime.getTime() - b.examTime.getTime())) {
    const length = clampMinutes(student.lessonMinutes) * MINUTE;
    if (!length) continue;
    const end = latestFreeEnd(student.examTime.getTime() - early, length, taken);
    const lesson = { start: end - length, end };
    lessons.set(student.key, lesson);
    taken.push(lesson);
  }

  const firstAtCentre = Math.min(
    ...busy.map(block => block.start),
    ...[...lessons.values()].map(block => block.start)
  );
  const leaveCentre = Math.max(...busy.map(block => block.end));

  // Count the pickups backwards from the first lesson or check-in.
  const pickups: number[] = new Array(students.length);
  let cursor = firstAtCentre - buffer - legs[students.length];
  for (let index = students.length - 1; index >= 0; index -= 1) {
    pickups[index] = cursor;
    cursor -= legs[index];
  }
  const leaveStart = cursor;

  // Drive back in reverse: the last student picked up is dropped off first.
  const dropoffs: number[] = new Array(students.length);
  cursor = leaveCentre;
  for (let index = students.length - 1; index >= 0; index -= 1) {
    cursor += legs[index + 1];
    dropoffs[index] = cursor;
  }
  const backAtStart = cursor + legs[0];

  return {
    leaveStart: new Date(leaveStart),
    arriveCentre: new Date(firstAtCentre - buffer),
    leaveCentre: new Date(leaveCentre),
    backAtStart: new Date(backAtStart),
    warnings,
    students: students.map((student, index) => {
      const lesson = lessons.get(student.key);
      const window = busy[index];
      return {
        key: student.key,
        pickup: new Date(pickups[index]),
        lessonStart: lesson ? new Date(lesson.start) : null,
        lessonEnd: lesson ? new Date(lesson.end) : null,
        checkIn: new Date(window.start),
        examStart: new Date(student.examTime.getTime()),
        examEnd: new Date(window.end),
        dropoff: new Date(dropoffs[index]),
      };
    }),
  };
}

/**
 * Suggested pickup order: from the start, go to the nearest student, then the
 * student nearest to them, and so on. `minutes(from, to)` uses 0 for the start
 * and 1..count for the students; it returns null when a time is unknown.
 * Returns student indexes (0-based) in pickup order.
 */
export function nearestFirstOrder(count: number, minutes: (from: number, to: number) => number | null): number[] {
  const remaining = Array.from({ length: count }, (_, index) => index);
  const order: number[] = [];
  let current = 0;
  while (remaining.length) {
    let bestPosition = 0;
    let bestMinutes = Infinity;
    remaining.forEach((studentIndex, position) => {
      const value = minutes(current, studentIndex + 1);
      if (value !== null && value < bestMinutes) {
        bestMinutes = value;
        bestPosition = position;
      }
    });
    const [next] = remaining.splice(bestPosition, 1);
    order.push(next);
    current = next + 1;
  }
  return order;
}
