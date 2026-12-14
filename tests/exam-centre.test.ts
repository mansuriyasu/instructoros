import test from 'node:test';
import assert from 'node:assert/strict';
import { examCentreSearchQuery, findExamCentreService, getExamCentreAddress, isExamCentreCategory } from '../src/lib/exam-centre';
import type { Service } from '../src/lib/types';

const service = (id: string, name: string, category: string, address?: string): Service => ({ id, name, category, price: 0, order: 0, address });

const services = [
  service('lesson', 'Peterborough lesson', 'Lessons'),
  service('ptbo', 'Peterborough DriveTest', 'Exam Center', '1 Test Rd, Peterborough, ON'),
  service('oshawa', 'Oshawa', 'Exam Centre'),
];

test('only exam-centre services match a centre name', () => {
  assert.equal(isExamCentreCategory(' exam centre '), true);
  assert.equal(isExamCentreCategory('Lessons'), false);
  assert.equal(findExamCentreService(services, 'Peterborough')?.id, 'ptbo');
  assert.equal(findExamCentreService(services, 'oshawa')?.id, 'oshawa');
  assert.equal(findExamCentreService(services, 'Toronto Metro East'), null);
  assert.equal(findExamCentreService(services, ''), null);
});

test('address comes from the booking, then the service, then another booking at the centre', () => {
  const base = { id: 'e1', start: '2026-12-14T15:00:00.000Z' };
  assert.equal(getExamCentreAddress({ ...base, examCenter: 'Peterborough', examCenterAddress: 'Own address' }, services), 'Own address');
  assert.equal(getExamCentreAddress({ ...base, examCenter: 'Peterborough', examCenterAddress: null }, services), '1 Test Rd, Peterborough, ON');

  const others = [
    { id: 'old', start: '2026-10-01T15:00:00.000Z', examCenter: 'Oshawa', examCenterAddress: 'Older Oshawa address' },
    { id: 'new', start: '2026-11-01T15:00:00.000Z', examCenter: 'oshawa ', examCenterAddress: 'Newer Oshawa address' },
  ];
  assert.equal(getExamCentreAddress({ ...base, examCenter: 'Oshawa' }, services, others), 'Newer Oshawa address');
  assert.equal(getExamCentreAddress({ ...base, examCenter: 'Oshawa' }, services, []), null);
  assert.equal(getExamCentreAddress({ ...base, examCenter: '' }, services, others), null);
});

test('map search text names the DriveTest centre once', () => {
  assert.equal(examCentreSearchQuery('Peterborough'), 'Peterborough DriveTest Centre');
  assert.equal(examCentreSearchQuery('Peterborough DriveTest'), 'Peterborough DriveTest');
  assert.equal(examCentreSearchQuery('  '), null);
});
