// Unit tests for pure helpers used across the workspace. Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv } from '../src/dashboard/utils/csv.ts';
import { formatINR, formatDelta, getInitials } from '../src/dashboard/utils/format.ts';

test('CSV parser handles quoted commas, escaped quotes and line endings', () => {
  const rows = parseCsv('name,amount\r\n"Sharma, Traders",1200\r\n"He said ""hi""",5\n');
  assert.deepEqual(rows, [
    ['name', 'amount'],
    ['Sharma, Traders', '1200'],
    ['He said "hi"', '5'],
  ]);
});

test('money is formatted with Indian digit grouping and the rupee sign', () => {
  assert.equal(formatINR(1234567), '₹12,34,567');
  assert.equal(formatINR(0), '₹0');
});

test('period-over-period change reports direction and handles a zero base', () => {
  assert.deepEqual(formatDelta(110, 100), { label: '+10%', positive: true });
  assert.deepEqual(formatDelta(90, 100), { label: '-10%', positive: false });
  assert.equal(formatDelta(50, 0).positive, true);
});

test('initials come from the first two words of a name', () => {
  assert.equal(getInitials('Pearlin Dadhania'), 'PD');
  assert.equal(getInitials('Asha'), 'A');
});
