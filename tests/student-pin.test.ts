import { test } from 'node:test';
import assert from 'node:assert/strict';
import { comparePinned } from '../src/lib/student-pin';

test('pinned students come first, newest pin on top, others keep their order', () => {
  const list = [
    { id: 'a' },
    { id: 'b', pinnedAt: '2026-12-01T10:00:00.000Z' },
    { id: 'c', pinnedAt: null },
    { id: 'd', pinnedAt: '2026-12-05T10:00:00.000Z' },
    { id: 'e' },
  ];
  const sorted = [...list].sort(comparePinned).map(student => student.id);
  assert.deepEqual(sorted, ['d', 'b', 'a', 'c', 'e']);
});
