import test from 'node:test';
import assert from 'node:assert/strict';
import {
  generateSampleDatesheetCsv,
  mapSheetRowsToDrafts,
  normalizeParsedDate,
  normalizeParsedTime,
  parseDelimitedScheduleText,
} from './datesheetImport';
import type { Subject } from '../types/study';

const subjects: Subject[] = [
  { id: 'subj-math', name: 'Applied Mathematics', color: '#2563eb', order: 0, chapters: [] },
  { id: 'subj-phys', name: 'Physics & Electromagnetism', color: '#059669', order: 1, chapters: [] },
];

test('normalizeParsedDate handles ISO, DMY slash, natural strings, and Excel serial numbers', () => {
  assert.equal(normalizeParsedDate('2027-01-15'), '2027-01-15');
  assert.equal(normalizeParsedDate('25/01/2027'), '2027-01-25');
  assert.equal(normalizeParsedDate('Dec 20, 2026'), '2026-12-20');
  // Excel serial 46402 = 2027-01-15
  assert.equal(normalizeParsedDate(46402), '2027-01-15');
  assert.equal(normalizeParsedDate(''), '');
});

test('normalizeParsedTime parses 12h, 24h, and Excel day-fraction times', () => {
  assert.deepEqual(normalizeParsedTime('09:30 AM'), {
    examTime: '09:30',
    shiftLabel: '09:30 AM',
  });
  assert.deepEqual(normalizeParsedTime('2:15 PM'), {
    examTime: '14:15',
    shiftLabel: '2:15 PM',
  });
  assert.deepEqual(normalizeParsedTime('14:00'), {
    examTime: '14:00',
    shiftLabel: '',
  });
  assert.deepEqual(normalizeParsedTime(0.5), {
    examTime: '12:00',
    shiftLabel: 'Afternoon Shift',
  });
});

test('parseDelimitedScheduleText parses CSV, tab-separated, and sample template cleanly', () => {
  const csv = generateSampleDatesheetCsv();
  const parsedCsv = parseDelimitedScheduleText(csv, subjects);
  assert.equal(parsedCsv.length, 3);
  assert.equal(parsedCsv[0].subjectName, 'Applied Mathematics');
  assert.equal(parsedCsv[0].subjectId, 'subj-math');
  assert.equal(parsedCsv[0].examDate, '2027-01-12');
  assert.equal(parsedCsv[0].examTime, '09:30');
  assert.equal(parsedCsv[0].shiftLabel, 'Morning Shift (09:30 - 12:30)');
  assert.equal(
    parsedCsv[0].syllabusScope,
    'Differential Calculus & Optimization; Linear Algebra'
  );

  const pastedTabs = [
    'Physics & Electromagnetism\t2027-02-04\t10:00 AM\tWave Optics & Interference',
    'Chemistry\t08/02/2027\t02:30 PM\tThermodynamics',
  ].join('\n');
  const parsedTabs = parseDelimitedScheduleText(pastedTabs, subjects);
  assert.equal(parsedTabs.length, 2);
  assert.equal(parsedTabs[0].subjectId, 'subj-phys');
  assert.equal(parsedTabs[0].examTime, '10:00');
  assert.equal(parsedTabs[1].subjectId, undefined);
  assert.equal(parsedTabs[1].examDate, '2027-02-08');
  assert.equal(parsedTabs[1].examTime, '14:30');
});

test('mapSheetRowsToDrafts skips empty rows and header rows', () => {
  const rows = [
    ['Subject Name', 'Exam Date', 'Time', 'Chapters'],
    ['', '', '', ''],
    ['Biology', '2027-03-10', '09:00', 'Genetics & Evolution'],
  ];
  const drafts = mapSheetRowsToDrafts(rows, subjects);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].subjectName, 'Biology');
  assert.equal(drafts[0].examDate, '2027-03-10');
  assert.equal(drafts[0].syllabusScope, 'Genetics & Evolution');
});
