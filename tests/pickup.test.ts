import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getLessonPickupAddress, hasCustomPickup } from '../src/lib/pickup';

test('uses the lesson pickup when one is saved', () => {
  assert.equal(getLessonPickupAddress({ customPickupAddress: ' 1 School Rd ' }, '9 Home St'), '1 School Rd');
  assert.equal(hasCustomPickup({ customPickupAddress: '1 School Rd' }), true);
});

test('falls back to the home address', () => {
  assert.equal(getLessonPickupAddress({ customPickupAddress: null }, '9 Home St'), '9 Home St');
  assert.equal(getLessonPickupAddress({ customPickupAddress: '   ' }, '9 Home St'), '9 Home St');
  assert.equal(getLessonPickupAddress({}, ''), undefined);
  assert.equal(hasCustomPickup({ customPickupAddress: '  ' }), false);
});
