import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	formatDate,
	formatDay,
	formatMonthName,
	formatShortDay,
	formatTime,
	getYearMonth,
	newestFirst,
	toDayISO,
	toISO,
} from './date.ts';

// 20:00 UTC on 31 January is 01:30 on 1 February in India.
const LATE_UTC = new Date('2026-01-31T20:00:00Z');
const AFTERNOON = new Date('2026-05-13T12:06:00Z'); // 5:36 pm in India

test('dates are seen in India time, not the build machine’s', () => {
	assert.deepEqual(getYearMonth(LATE_UTC), { year: 2026, month: '02' });
	assert.equal(toDayISO(LATE_UTC), '2026-02-01');
});

test('formatDate keeps a two-digit hour', () => {
	assert.equal(formatDate(AFTERNOON), '13 May 2026, 05:36 pm');
	assert.equal(formatDate(undefined), '');
});

test('formatDay, formatTime and formatMonthName', () => {
	assert.equal(formatDay(AFTERNOON), 'Wednesday, 13 May 2026');
	assert.equal(formatTime(AFTERNOON), '5:36 pm');
	assert.equal(formatMonthName(2026, 10), 'October');
});

test('toISO is a UTC timestamp', () => {
	assert.equal(toISO(AFTERNOON), '2026-05-13T12:06:00Z');
});

test('newestFirst sorts newest first', () => {
	const sorted = [LATE_UTC, AFTERNOON].sort(newestFirst);
	assert.deepEqual(sorted, [AFTERNOON, LATE_UTC]);
});

test('formatShortDay: day, short month and year, in India time', () => {
	assert.equal(formatShortDay(AFTERNOON), '13 May 2026');
	assert.equal(formatShortDay(LATE_UTC), '1 Feb 2026');
});
